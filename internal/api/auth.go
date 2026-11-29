package api

import (
	"context"
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"net/http"
	"os"
	"strings"
	"sync"
	"time"

	"golang.org/x/crypto/bcrypt"
)

const (
	RoleInvestigacion = "investigacion"
	RolePolicia       = "policia"
)

type User struct {
	Username     string
	DisplayName  string
	Role         string
	PasswordHash []byte
	Unit         string
}

type Claims struct {
	Sub  string `json:"sub"`
	Name string `json:"name"`
	Role string `json:"role"`
	Unit string `json:"unit"`
	Exp  int64  `json:"exp"`
	Iat  int64  `json:"iat"`
}

type AuthService struct {
	secret []byte
	users  map[string]*User
	ttl    time.Duration

	mu          sync.Mutex
	fails       map[string]int
	lockedUntil map[string]time.Time
}

type authError struct {
	code int
	msg  string
}

func (e *authError) Error() string { return e.msg }

var (
	errBadCreds  = &authError{code: http.StatusUnauthorized, msg: "credenciales inválidas"}
	errLocked    = &authError{code: http.StatusTooManyRequests, msg: "cuenta bloqueada 15 min por intentos fallidos"}
	errNoAuth    = &authError{code: http.StatusUnauthorized, msg: "se requiere autenticación"}
	errForbidden = &authError{code: http.StatusForbidden, msg: "rol insuficiente para esta operación"}
)

func NewAuthService() *AuthService {
	secret := []byte(envOr("PNP_JWT_SECRET", "pc4-pnp-dev-secret-cambiar-en-prod-32b"))
	a := &AuthService{
		secret:      secret,
		users:       map[string]*User{},
		ttl:         8 * time.Hour,
		fails:       map[string]int{},
		lockedUntil: map[string]time.Time{},
	}
	a.register(
		envOr("PNP_ADMIN_USER", "investigacion"),
		envOr("PNP_ADMIN_PASS", "PNP-Inv-2026!"),
		"Analista de investigación",
		RoleInvestigacion,
		"Área de investigación",
	)
	a.register(
		envOr("PNP_POLICIA_USER", "policia"),
		envOr("PNP_POLICIA_PASS", "PNP-Pol-2026!"),
		"Personal operativo",
		RolePolicia,
		"Unidad operativa",
	)
	return a
}

func envOr(k, def string) string {
	if v := os.Getenv(k); v != "" {
		return v
	}
	return def
}

func (a *AuthService) register(user, pass, name, role, unit string) {
	hash, err := bcrypt.GenerateFromPassword([]byte(pass), bcrypt.DefaultCost)
	if err != nil {
		panic(err)
	}
	a.users[user] = &User{
		Username: user, DisplayName: name, Role: role,
		PasswordHash: hash, Unit: unit,
	}
}

func (a *AuthService) Authenticate(username, password string) (*Claims, string, error) {
	a.mu.Lock()
	if until, ok := a.lockedUntil[username]; ok && time.Now().Before(until) {
		a.mu.Unlock()
		return nil, "", errLocked
	}
	a.mu.Unlock()

	u, ok := a.users[username]
	if !ok || bcrypt.CompareHashAndPassword(u.PasswordHash, []byte(password)) != nil {
		a.mu.Lock()
		a.fails[username]++
		if a.fails[username] >= 5 {
			a.lockedUntil[username] = time.Now().Add(15 * time.Minute)
			a.fails[username] = 0
		}
		a.mu.Unlock()
		return nil, "", errBadCreds
	}

	a.mu.Lock()
	delete(a.fails, username)
	delete(a.lockedUntil, username)
	a.mu.Unlock()

	now := time.Now()
	c := &Claims{
		Sub: u.Username, Name: u.DisplayName, Role: u.Role, Unit: u.Unit,
		Iat: now.Unix(), Exp: now.Add(a.ttl).Unix(),
	}
	tok, err := a.sign(c)
	return c, tok, err
}

func (a *AuthService) sign(c *Claims) (string, error) {
	header := base64.RawURLEncoding.EncodeToString([]byte(`{"alg":"HS256","typ":"JWT"}`))
	payload, err := json.Marshal(c)
	if err != nil {
		return "", err
	}
	body := header + "." + base64.RawURLEncoding.EncodeToString(payload)
	mac := hmac.New(sha256.New, a.secret)
	_, _ = mac.Write([]byte(body))
	sig := base64.RawURLEncoding.EncodeToString(mac.Sum(nil))
	return body + "." + sig, nil
}

func (a *AuthService) Parse(token string) (*Claims, error) {
	parts := strings.Split(token, ".")
	if len(parts) != 3 {
		return nil, errNoAuth
	}
	body := parts[0] + "." + parts[1]
	mac := hmac.New(sha256.New, a.secret)
	_, _ = mac.Write([]byte(body))
	expected := mac.Sum(nil)
	got, err := base64.RawURLEncoding.DecodeString(parts[2])
	if err != nil || !hmac.Equal(expected, got) {
		return nil, errNoAuth
	}
	raw, err := base64.RawURLEncoding.DecodeString(parts[1])
	if err != nil {
		return nil, errNoAuth
	}
	var c Claims
	if err := json.Unmarshal(raw, &c); err != nil {
		return nil, errNoAuth
	}
	if time.Now().Unix() > c.Exp {
		return nil, &authError{code: http.StatusUnauthorized, msg: "sesión expirada"}
	}
	return &c, nil
}

func (a *AuthService) fromRequest(r *http.Request) (*Claims, error) {
	h := r.Header.Get("Authorization")
	if h == "" {
		return nil, errNoAuth
	}
	const p = "Bearer "
	if !strings.HasPrefix(h, p) {
		return nil, errNoAuth
	}
	return a.Parse(strings.TrimSpace(h[len(p):]))
}

type ctxKey int

const claimsKey ctxKey = 1

func withClaims(ctx context.Context, c *Claims) context.Context {
	return context.WithValue(ctx, claimsKey, c)
}

func claimsFrom(r *http.Request) *Claims {
	v := r.Context().Value(claimsKey)
	if c, ok := v.(*Claims); ok {
		return c
	}
	return nil
}

func requireRoles(auth *AuthService, roles ...string) func(http.HandlerFunc) http.HandlerFunc {
	allowed := map[string]struct{}{}
	for _, r := range roles {
		allowed[r] = struct{}{}
	}
	return func(next http.HandlerFunc) http.HandlerFunc {
		return func(w http.ResponseWriter, r *http.Request) {
			c, err := auth.fromRequest(r)
			if err != nil {
				if ae, ok := err.(*authError); ok {
					writeErr(w, ae.code, ae.msg)
				} else {
					writeErr(w, http.StatusUnauthorized, err.Error())
				}
				return
			}
			if _, ok := allowed[c.Role]; !ok {
				writeErr(w, http.StatusForbidden, errForbidden.msg)
				return
			}
			next(w, r.WithContext(withClaims(r.Context(), c)))
		}
	}
}

func writeAuthErr(w http.ResponseWriter, err error) {
	if ae, ok := err.(*authError); ok {
		writeErr(w, ae.code, ae.msg)
		return
	}
	writeErr(w, http.StatusUnauthorized, err.Error())
}

func randomID(n int) string {
	b := make([]byte, n)
	_, _ = rand.Read(b)
	return base64.RawURLEncoding.EncodeToString(b)
}

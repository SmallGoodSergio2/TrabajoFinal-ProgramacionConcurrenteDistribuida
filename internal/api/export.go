package api

import (
	"crypto/aes"
	"crypto/cipher"
	"crypto/rand"
	"encoding/base64"
	"encoding/json"
	"io"
	"net/http"
	"sync"
	"time"

	"golang.org/x/crypto/scrypt"
)

type exportRequest struct {
	Passphrase string `json:"passphrase"`
	Anio       int    `json:"anio"`
	Mes        int    `json:"mes"`
	LimaOnly   bool   `json:"lima_only"`
}

type auditEntry struct {
	ID        string    `json:"id"`
	Actor     string    `json:"actor"`
	Role      string    `json:"role"`
	Action    string    `json:"action"`
	Detail    string    `json:"detail"`
	At        time.Time `json:"at"`
	IP        string    `json:"ip"`
}

type auditLog struct {
	mu   sync.Mutex
	items []auditEntry
}

func (a *auditLog) add(e auditEntry) {
	a.mu.Lock()
	defer a.mu.Unlock()
	a.items = append([]auditEntry{e}, a.items...)
	if len(a.items) > 200 {
		a.items = a.items[:200]
	}
}

func (a *auditLog) list(n int) []auditEntry {
	a.mu.Lock()
	defer a.mu.Unlock()
	if n <= 0 || n > len(a.items) {
		n = len(a.items)
	}
	out := make([]auditEntry, n)
	copy(out, a.items[:n])
	return out
}

func (s *Server) handleExport(w http.ResponseWriter, r *http.Request) {
	var req exportRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeErr(w, http.StatusBadRequest, "JSON inválido")
		return
	}
	if len(req.Passphrase) < 12 {
		writeErr(w, http.StatusBadRequest, "passphrase de exportación: mínimo 12 caracteres")
		return
	}
	claims := claimsFrom(r)
	data := s.prepared()
	if data == nil {
		writeErr(w, http.StatusServiceUnavailable, "dataset aún no cargado")
		return
	}

	now := time.Now()
	if req.Anio <= 0 {
		req.Anio = now.Year()
	}
	if req.Mes <= 0 {
		req.Mes = int(now.Month())
	}

	type distRow struct {
		Ubigeo     int               `json:"ubigeo"`
		Distrito   string            `json:"distrito"`
		Provincia  string            `json:"provincia"`
		Total      int64             `json:"total_historico"`
		AvgMonthly float64           `json:"promedio_mensual"`
		TopClass   string            `json:"modalidad_predicha,omitempty"`
		TopProb    float64           `json:"probabilidad,omitempty"`
		Probs      map[string]float64 `json:"distribucion,omitempty"`
	}

	rows := make([]distRow, 0, len(data.DistrictList))
	for _, d := range data.DistrictList {
		if req.LimaOnly && (d.Ubigeo < 150101 || d.Ubigeo > 150143) {
			continue
		}
		rows = append(rows, distRow{
			Ubigeo: d.Ubigeo, Distrito: d.Dist, Provincia: d.Prov,
			Total: d.Total, AvgMonthly: d.AvgMonthly,
		})
	}

	preds, _ := s.store.ListPredictions(r.Context(), 100)
	payload := map[string]any{
		"clasificacion":    "RESERVADO — USO EXCLUSIVO PNP / ANÁLISIS",
		"generado_en":      now.UTC().Format(time.RFC3339),
		"generado_por":     claims.Sub,
		"unidad":           claims.Unit,
		"periodo":          map[string]int{"anio": req.Anio, "mes": req.Mes},
		"clases":           data.Classes,
		"distritos":        rows,
		"predicciones_recientes": preds,
		"aviso":            "Documento cifrado AES-256-GCM. Conservar la passphrase fuera de banda.",
	}
	plain, err := json.MarshalIndent(payload, "", "  ")
	if err != nil {
		writeErr(w, http.StatusInternalServerError, err.Error())
		return
	}

	salt := make([]byte, 16)
	if _, err := io.ReadFull(rand.Reader, salt); err != nil {
		writeErr(w, http.StatusInternalServerError, "no se pudo generar salt")
		return
	}
	key, err := scrypt.Key([]byte(req.Passphrase), salt, 1<<15, 8, 1, 32)
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "KDF falló")
		return
	}
	block, err := aes.NewCipher(key)
	if err != nil {
		writeErr(w, http.StatusInternalServerError, err.Error())
		return
	}
	gcm, err := cipher.NewGCM(block)
	if err != nil {
		writeErr(w, http.StatusInternalServerError, err.Error())
		return
	}
	nonce := make([]byte, gcm.NonceSize())
	if _, err := io.ReadFull(rand.Reader, nonce); err != nil {
		writeErr(w, http.StatusInternalServerError, "nonce")
		return
	}
	ciphertext := gcm.Seal(nil, nonce, plain, nil)

	s.audit.add(auditEntry{
		ID: randomID(8), Actor: claims.Sub, Role: claims.Role,
		Action: "export_cifrado", Detail: "distritos+predicciones AES-256-GCM",
		At: now.UTC(), IP: r.RemoteAddr,
	})

	writeJSON(w, http.StatusOK, map[string]any{
		"format":     "pnp-export-v1",
		"alg":        "AES-256-GCM",
		"kdf":        "scrypt(N=32768,r=8,p=1)",
		"salt_b64":   base64.StdEncoding.EncodeToString(salt),
		"nonce_b64":  base64.StdEncoding.EncodeToString(nonce),
		"cipher_b64": base64.StdEncoding.EncodeToString(ciphertext),
		"bytes_plain": len(plain),
		"filename":   "pnp-export-" + now.Format("20060102-150405") + ".pnpenc.json",
		"clasificacion": "RESERVADO",
	})
}

func (s *Server) handleAudit(w http.ResponseWriter, r *http.Request) {
	writeJSON(w, http.StatusOK, map[string]any{"items": s.audit.list(50)})
}

package api

import (
	"encoding/json"
	"net/http"
	"strconv"
	"strings"
	"time"
)

func nowUTC() time.Time { return time.Now().UTC() }

func (s *Server) handleLogin(w http.ResponseWriter, r *http.Request) {
	var req struct {
		Username string `json:"username"`
		Password string `json:"password"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeErr(w, http.StatusBadRequest, "JSON inválido")
		return
	}
	req.Username = strings.TrimSpace(req.Username)
	c, tok, err := s.auth.Authenticate(req.Username, req.Password)
	if err != nil {
		writeAuthErr(w, err)
		return
	}
	s.audit.add(auditEntry{
		ID: randomID(8), Actor: c.Sub, Role: c.Role, Action: "login",
		Detail: "acceso al sistema operativo", At: nowUTC(), IP: r.RemoteAddr,
	})
	writeJSON(w, http.StatusOK, map[string]any{
		"token": tok,
		"user": map[string]any{
			"username": c.Sub, "name": c.Name, "role": c.Role, "unit": c.Unit, "exp": c.Exp,
		},
	})
}

func (s *Server) handleMe(w http.ResponseWriter, r *http.Request) {
	c := claimsFrom(r)
	writeJSON(w, http.StatusOK, map[string]any{
		"username": c.Sub, "name": c.Name, "role": c.Role, "unit": c.Unit, "exp": c.Exp,
	})
}

func (s *Server) handleDistricts(w http.ResponseWriter, r *http.Request) {
	data := s.prepared()
	if data == nil {
		writeErr(w, http.StatusServiceUnavailable, "dataset aún no cargado")
		return
	}
	limaOnly := r.URL.Query().Get("lima") == "1" || r.URL.Query().Get("lima") == "true"
	type item struct {
		Ubigeo     int     `json:"ubigeo"`
		Distrito   string  `json:"distrito"`
		Provincia  string  `json:"provincia"`
		Dpto       string  `json:"departamento"`
		Total      int64   `json:"total"`
		AvgMonthly float64 `json:"avg_monthly"`
		Months     int     `json:"months"`
		TopClass   string  `json:"top_class"`
		TopShare   float64 `json:"top_share"`
	}
	out := make([]item, 0, 64)
	for _, d := range data.DistrictList {
		if limaOnly && (d.Ubigeo < 150101 || d.Ubigeo > 150143) {
			continue
		}
		topName, topShare := "", 0.0
		for i, name := range data.Classes {
			if i < len(d.ClassShare) && d.ClassShare[i] > topShare {
				topShare = d.ClassShare[i]
				topName = name
			}
		}
		out = append(out, item{
			Ubigeo: d.Ubigeo, Distrito: d.Dist, Provincia: d.Prov, Dpto: d.Dpto,
			Total: d.Total, AvgMonthly: d.AvgMonthly, Months: d.Months,
			TopClass: topName, TopShare: topShare,
		})
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"count": len(out), "lima_only": limaOnly, "items": out,
		"years": map[string]int{"min": data.MinYear, "max": data.MaxYear},
	})
}

func (s *Server) handleDistrictDetail(w http.ResponseWriter, r *http.Request) {
	ubigeo, err := strconv.Atoi(r.PathValue("ubigeo"))
	if err != nil || ubigeo <= 0 {
		writeErr(w, http.StatusBadRequest, "ubigeo inválido")
		return
	}
	data := s.prepared()
	if data == nil {
		writeErr(w, http.StatusServiceUnavailable, "dataset aún no cargado")
		return
	}
	d, ok := data.Districts[ubigeo]
	if !ok {
		writeErr(w, http.StatusNotFound, "distrito no encontrado en dataset")
		return
	}
	shares := map[string]float64{}
	topName, topShare := "", 0.0
	for i, name := range data.Classes {
		if i < len(d.ClassShare) {
			shares[name] = d.ClassShare[i]
			if d.ClassShare[i] > topShare {
				topShare = d.ClassShare[i]
				topName = name
			}
		}
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"ubigeo": d.Ubigeo, "distrito": d.Dist, "provincia": d.Prov,
		"departamento": d.Dpto, "total": d.Total, "avg_monthly": d.AvgMonthly,
		"months": d.Months, "class_share": shares,
		"top_class": topName, "top_share": topShare,
	})
}

// Unidades de referencia: zonales (DIVINCRI), metropolitanas (DIRINCRI),
// distritales (DEPINCRI) y grupos especiales (Halcones) por hotspots.
func (s *Server) handleUnits(w http.ResponseWriter, r *http.Request) {
	limaAll := []int{
		150101, 150102, 150103, 150104, 150105, 150106, 150107, 150108, 150109,
		150110, 150111, 150112, 150113, 150114, 150115, 150116, 150117, 150118,
		150119, 150120, 150121, 150122, 150123, 150124, 150125, 150126, 150127,
		150128, 150129, 150130, 150131, 150132, 150133, 150134, 150135, 150136,
		150137, 150138, 150139, 150140, 150141, 150142, 150143,
	}
	norte := []int{150110, 150112, 150117, 150125, 150106, 150102, 150139}
	este := []int{150132, 150103, 150111, 150137, 150118, 150107, 150109}
	sur := []int{150133, 150143, 150142, 150108, 150140, 150119, 150123, 150124, 150126, 150127, 150129, 150138}
	centro := []int{150101, 150115, 150128, 150105, 150113, 150116, 150104, 150120, 150121, 150122, 150130, 150131, 150134, 150136, 150141}
	oeste := []int{150135, 150114} // SMP / La Molina quedan en este/oeste referencial

	writeJSON(w, http.StatusOK, map[string]any{
		"aviso": "Cada distrito pertenece a una macrozona DIVINCRI. DIRINCRI cubre toda Lima. Los Halcones operan en hotspots.",
		"unidades": []map[string]any{
			{
				"id": "DIRINCRI-LIM", "nombre": "DIRINCRI Lima", "tipo": "Dirección",
				"alcance": "metropolitano",
				"cobertura": "Toda Lima Metropolitana",
				"nota": "Coordina investigación a nivel ciudad; no es un distrito.",
				"distritos": limaAll,
			},
			{
				"id": "DIVINCRI-NORTE", "nombre": "DIVINCRI Macro Norte", "tipo": "División",
				"alcance": "zonal",
				"cobertura": "Comas, Independencia, Los Olivos, Puente Piedra, Carabayllo, Ancón, Santa Rosa",
				"distritos": norte,
			},
			{
				"id": "DIVINCRI-ESTE", "nombre": "DIVINCRI Macro Este", "tipo": "División",
				"alcance": "zonal",
				"cobertura": "SJL, Ate, El Agustino, Santa Anita, Lurigancho, Chaclacayo, Cieneguilla",
				"distritos": este,
			},
			{
				"id": "DIVINCRI-SUR", "nombre": "DIVINCRI Macro Sur", "tipo": "División",
				"alcance": "zonal",
				"cobertura": "SJM, VMT, VES, Chorrillos, Surco, Lurín y balnearios sur",
				"distritos": sur,
			},
			{
				"id": "DIVINCRI-CENTRO", "nombre": "DIVINCRI Macro Centro", "tipo": "División",
				"alcance": "zonal",
				"cobertura": "Cercado, La Victoria, Rímac, Breña, Jesús María, Lince y distritos céntricos",
				"distritos": centro,
			},
			{
				"id": "DIVINCRI-OESTE", "nombre": "DIVINCRI Macro Oeste", "tipo": "División",
				"alcance": "zonal",
				"cobertura": "San Martín de Porres, La Molina (referencia zonal)",
				"distritos": oeste,
			},
			{
				"id": "HALCONES", "nombre": "Grupo Especial Los Halcones", "tipo": "Grupo especial",
				"alcance": "operativo",
				"cobertura": "Hotspots: SJL, Comas, La Victoria, Cercado, VES, VMT",
				"nota": "Intervención rápida; no fija un solo distrito.",
				"distritos": []int{150132, 150110, 150115, 150101, 150142, 150143},
			},
			{
				"id": "DEPINCRI-SJL", "nombre": "DEPINCRI San Juan de Lurigancho", "tipo": "Departamento",
				"alcance": "distrital", "cobertura": "San Juan de Lurigancho",
				"distritos": []int{150132},
			},
			{
				"id": "DEPINCRI-COMAS", "nombre": "DEPINCRI Comas", "tipo": "Departamento",
				"alcance": "distrital", "cobertura": "Comas",
				"distritos": []int{150110},
			},
			{
				"id": "DEPINCRI-ATE", "nombre": "DEPINCRI Ate", "tipo": "Departamento",
				"alcance": "distrital", "cobertura": "Ate",
				"distritos": []int{150103},
			},
			{
				"id": "DEPINCRI-SMP", "nombre": "DEPINCRI San Martín de Porres", "tipo": "Departamento",
				"alcance": "distrital", "cobertura": "San Martín de Porres",
				"distritos": []int{150135},
			},
			{
				"id": "DEPINCRI-VES", "nombre": "DEPINCRI Villa El Salvador", "tipo": "Departamento",
				"alcance": "distrital", "cobertura": "Villa El Salvador",
				"distritos": []int{150142},
			},
			{
				"id": "DEPINCRI-VMT", "nombre": "DEPINCRI Villa María del Triunfo", "tipo": "Departamento",
				"alcance": "distrital", "cobertura": "Villa María del Triunfo",
				"distritos": []int{150143},
			},
			{
				"id": "DEPINCRI-SJM", "nombre": "DEPINCRI San Juan de Miraflores", "tipo": "Departamento",
				"alcance": "distrital", "cobertura": "San Juan de Miraflores",
				"distritos": []int{150133},
			},
			{
				"id": "DEPINCRI-CERCADO", "nombre": "DEPINCRI Cercado de Lima", "tipo": "Departamento",
				"alcance": "distrital", "cobertura": "Cercado de Lima",
				"distritos": []int{150101},
			},
		},
	})
}

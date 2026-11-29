package api

import (
	"encoding/json"
	"net/http"
	"time"

	"github.com/gorilla/websocket"
)

var wsUpgrader = websocket.Upgrader{
	CheckOrigin: func(r *http.Request) bool { return true },
}

// handleWS emite cada 2s el estado del clúster (nodos, salud, train lock).
func (s *Server) handleWS(w http.ResponseWriter, r *http.Request) {
	conn, err := wsUpgrader.Upgrade(w, r, nil)
	if err != nil {
		return
	}
	defer conn.Close()

	_ = conn.SetReadDeadline(time.Now().Add(60 * time.Second))
	conn.SetPongHandler(func(string) error {
		_ = conn.SetReadDeadline(time.Now().Add(60 * time.Second))
		return nil
	})

	done := make(chan struct{})
	go func() {
		defer close(done)
		for {
			if _, _, err := conn.ReadMessage(); err != nil {
				return
			}
		}
	}()

	tick := time.NewTicker(2 * time.Second)
	defer tick.Stop()
	ping := time.NewTicker(20 * time.Second)
	defer ping.Stop()

	send := func() error {
		nodes := s.hub.Status()
		data := s.prepared()
		busy := !s.trainMu.TryLock()
		if !busy {
			s.trainMu.Unlock()
		}
		payload := map[string]any{
			"type":       "cluster_status",
			"time":       time.Now().UTC().Format(time.RFC3339),
			"nodes":      len(nodes),
			"node_list":  nodes,
			"data_ready": data != nil,
			"training":   busy,
		}
		if data != nil {
			payload["classes"] = len(data.Classes)
			payload["districts"] = len(data.Districts)
		}
		b, _ := json.Marshal(payload)
		_ = conn.SetWriteDeadline(time.Now().Add(5 * time.Second))
		return conn.WriteMessage(websocket.TextMessage, b)
	}

	_ = send()
	for {
		select {
		case <-done:
			return
		case <-ping.C:
			_ = conn.SetWriteDeadline(time.Now().Add(5 * time.Second))
			if err := conn.WriteMessage(websocket.PingMessage, nil); err != nil {
				return
			}
		case <-tick.C:
			if err := send(); err != nil {
				return
			}
		}
	}
}

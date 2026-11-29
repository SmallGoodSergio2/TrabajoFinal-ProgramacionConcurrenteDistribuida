package proto

import "github.com/SmallGoodSergio2/TrabajoFinal-ProgramacionConcurrenteDistribuida/internal/rf"

type Kind uint8

const (
	Register Kind = iota + 1
	Train
	TrainDone
	Predict
	PredictResp
	Ping
	Pong
	Err
)

func (k Kind) String() string {
	switch k {
	case Register:
		return "REGISTER"
	case Train:
		return "TRAIN"
	case TrainDone:
		return "TRAIN_DONE"
	case Predict:
		return "PREDICT"
	case PredictResp:
		return "PREDICT_RESP"
	case Ping:
		return "PING"
	case Pong:
		return "PONG"
	case Err:
		return "ERR"
	}
	return "?"
}

type Msg struct {
	Kind  Kind
	ReqID uint64

	NodeID string
	Cores  int

	Params       rf.Params
	DataPath     string
	TestFraction float64
	Shard        int
	NShards      int

	Rows   int
	Millis float64

	X      []float32
	Probs  []float32
	NTrees int

	Err string
}

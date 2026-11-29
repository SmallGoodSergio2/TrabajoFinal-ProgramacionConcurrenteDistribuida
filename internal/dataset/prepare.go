package dataset

import (
	"hash/fnv"
	"math"
	"runtime"
	"slices"
	"sort"
	"strconv"
	"sync"
)

const (
	FeatAnio = iota
	FeatMes
	FeatDpto
	FeatProv
	FeatUbigeo
	FeatVolumen
	FeatSeasonality
	FeatMesSin
	FeatMesCos
	BaseFeatures
)

const MaxClasses = 7

var BaseFeatureNames = []string{
	"anio", "mes", "departamento", "provincia", "ubigeo", "volumen_distrital",
	"seasonality", "mes_sin", "mes_cos",
}

func NumFeatures() int { return BaseFeatures + 3*MaxClasses }

func FeatureNames(classes []string) []string {
	names := append([]string{}, BaseFeatureNames...)
	prefixes := []string{"prior_", "lag_", "yoy_"}
	for _, prefix := range prefixes {
		for i := 0; i < MaxClasses; i++ {
			label := "cls"
			if i < len(classes) {
				label = classes[i]
			}
			names = append(names, prefix+label)
		}
	}
	return names
}

type District struct {
	Ubigeo     int     `json:"ubigeo"`
	Dpto       string  `json:"dpto"`
	Prov       string  `json:"prov"`
	Dist       string  `json:"dist"`
	Total      int64   `json:"total"`
	Months     int     `json:"months"`
	AvgMonthly float64 `json:"avg_monthly"`
	ClassShare []float64
}

type MonthKey struct {
	Ubigeo, Anio, Mes int
}

type Sample struct {
	Ubigeo   int
	Anio     int
	Mes      int
	Dpto     string
	Prov     string
	Dist     string
	Counts   []float64
	Total    float64
	Majority uint8
}

type Prepared struct {
	Records    []Record
	Samples    []Sample
	Classes    []string
	ClassIndex map[string]int
	Districts  map[int]*District
	ByKey      map[MonthKey]int

	DistrictList []*District
	Train        []int
	Test         []int
	Seasonality  [12]float64
	Aggregates   *Aggregates
	Load         LoadStats
	MinYear      int
	MaxYear      int
}

func Prepare(records []Record, load LoadStats, testFraction float64, workers int) *Prepared {
	if workers <= 0 {
		workers = runtime.NumCPU()
	}
	p := &Prepared{Records: records, Load: load, Districts: map[int]*District{}, ByKey: map[MonthKey]int{}, MinYear: math.MaxInt}

	classSet := map[string]struct{}{}
	for i := range records {
		r := &records[i]
		classSet[r.Modalidad] = struct{}{}
		p.MinYear = min(p.MinYear, r.Anio)
		p.MaxYear = max(p.MaxYear, r.Anio)
	}
	for c := range classSet {
		p.Classes = append(p.Classes, c)
	}
	sort.Strings(p.Classes)
	if len(p.Classes) > MaxClasses {
		p.Classes = p.Classes[:MaxClasses]
	}
	p.ClassIndex = make(map[string]int, len(p.Classes))
	for i, c := range p.Classes {
		p.ClassIndex[c] = i
	}
	nc := len(p.Classes)

	type accum struct {
		counts         []float64
		total          float64
		dpto, prov, dist string
	}
	groups := map[MonthKey]*accum{}
	for i := range records {
		r := &records[i]
		if r.Cantidad == 0 {
			continue
		}
		ci, ok := p.ClassIndex[r.Modalidad]
		if !ok {
			continue
		}
		key := MonthKey{r.Ubigeo, r.Anio, r.Mes}
		g := groups[key]
		if g == nil {
			g = &accum{counts: make([]float64, nc), dpto: r.Dpto, prov: r.Prov, dist: r.Dist}
			groups[key] = g
		}
		c := float64(r.Cantidad)
		g.counts[ci] += c
		g.total += c
	}

	keys := make([]MonthKey, 0, len(groups))
	for k := range groups {
		keys = append(keys, k)
	}
	sort.Slice(keys, func(i, j int) bool {
		a, b := keys[i], keys[j]
		if a.Ubigeo != b.Ubigeo {
			return a.Ubigeo < b.Ubigeo
		}
		if a.Anio != b.Anio {
			return a.Anio < b.Anio
		}
		return a.Mes < b.Mes
	})

	p.Samples = make([]Sample, 0, len(keys))
	for _, k := range keys {
		g := groups[k]
		maj := 0
		for c := 1; c < nc; c++ {
			if g.counts[c] > g.counts[maj] {
				maj = c
			}
		}
		p.ByKey[k] = len(p.Samples)
		p.Samples = append(p.Samples, Sample{
			Ubigeo: k.Ubigeo, Anio: k.Anio, Mes: k.Mes,
			Dpto: g.dpto, Prov: g.prov, Dist: g.dist,
			Counts: append([]float64(nil), g.counts...),
			Total: g.total, Majority: uint8(maj),
		})
	}

	threshold := uint32(testFraction * 1000)
	monthsSeen := map[int]map[int]struct{}{}
	classByDist := map[int][]float64{}
	for i := range p.Samples {
		s := &p.Samples[i]
		key := MonthKey{s.Ubigeo, s.Anio, s.Mes}
		d := p.Districts[s.Ubigeo]
		if d == nil {
			d = &District{Ubigeo: s.Ubigeo, Dpto: s.Dpto, Prov: s.Prov, Dist: s.Dist, ClassShare: make([]float64, nc)}
			p.Districts[s.Ubigeo] = d
			monthsSeen[s.Ubigeo] = map[int]struct{}{}
			classByDist[s.Ubigeo] = make([]float64, nc)
		}
		if groupHash(key)%1000 < threshold {
			p.Test = append(p.Test, i)
			continue
		}
		p.Train = append(p.Train, i)
		d.Total += int64(s.Total)
		monthsSeen[s.Ubigeo][s.Anio*12+s.Mes] = struct{}{}
		for c, v := range s.Counts {
			classByDist[s.Ubigeo][c] += v
		}
	}
	for u, d := range p.Districts {
		d.Months = len(monthsSeen[u])
		if d.Months > 0 {
			d.AvgMonthly = float64(d.Total) / float64(d.Months)
		}
		sum := 0.0
		for _, v := range classByDist[u] {
			sum += v
		}
		d.ClassShare = make([]float64, nc)
		if sum > 0 {
			for c, v := range classByDist[u] {
				d.ClassShare[c] = v / sum
			}
		}
		p.DistrictList = append(p.DistrictList, d)
	}
	slices.SortFunc(p.DistrictList, func(a, b *District) int { return a.Ubigeo - b.Ubigeo })

	p.Aggregates = aggregate(records, p.Districts, workers)
	p.Seasonality = seasonalityFromSamples(p.Samples, p.Train)
	return p
}

func seasonalityFromSamples(samples []Sample, train []int) [12]float64 {
	byYear := map[int]*[12]float64{}
	for _, i := range train {
		s := &samples[i]
		m := byYear[s.Anio]
		if m == nil {
			m = &[12]float64{}
			byYear[s.Anio] = m
		}
		m[s.Mes-1] += s.Total
	}
	var totals [12]float64
	for _, months := range byYear {
		complete := true
		for _, v := range months {
			if v == 0 {
				complete = false
				break
			}
		}
		if !complete {
			continue
		}
		for i, v := range months {
			totals[i] += v
		}
	}
	var mean float64
	for _, v := range totals {
		mean += v / 12
	}
	var idx [12]float64
	for i, v := range totals {
		idx[i] = 1
		if mean > 0 {
			idx[i] = v / mean
		}
	}
	return idx
}

func groupHash(k MonthKey) uint32 {
	h := fnv.New32a()
	var buf [32]byte
	b := strconv.AppendInt(buf[:0], int64(k.Ubigeo), 10)
	b = append(b, '|')
	b = strconv.AppendInt(b, int64(k.Anio), 10)
	b = append(b, '|')
	b = strconv.AppendInt(b, int64(k.Mes), 10)
	h.Write(b)
	return h.Sum32()
}

func ShardOf(k MonthKey, nShards int) int {
	if nShards <= 1 {
		return 0
	}
	return int(groupHash(k) % uint32(nShards))
}

func prevMonth(anio, mes int) (int, int) {
	if mes <= 1 {
		return anio - 1, 12
	}
	return anio, mes - 1
}

func (p *Prepared) sharesAt(ubigeo, anio, mes int) []float64 {
	if idx, ok := p.ByKey[MonthKey{ubigeo, anio, mes}]; ok {
		s := &p.Samples[idx]
		out := make([]float64, len(p.Classes))
		if s.Total > 0 {
			for c, v := range s.Counts {
				if c < len(out) {
					out[c] = v / s.Total
				}
			}
		}
		return out
	}
	return nil
}

func (p *Prepared) lagShares(ubigeo, anio, mes int) []float64 {
	pa, pm := prevMonth(anio, mes)
	if sh := p.sharesAt(ubigeo, pa, pm); sh != nil {
		return sh
	}
	if d := p.Districts[ubigeo]; d != nil && len(d.ClassShare) > 0 {
		return append([]float64(nil), d.ClassShare...)
	}
	return make([]float64, len(p.Classes))
}

func (p *Prepared) yoyShares(ubigeo, anio, mes int) []float64 {
	if sh := p.sharesAt(ubigeo, anio-1, mes); sh != nil {
		return sh
	}
	return p.lagShares(ubigeo, anio, mes)
}

func (p *Prepared) Features(ubigeo, anio, mes int, dst []float32) ([]float32, bool) {
	d, ok := p.Districts[ubigeo]
	if !ok {
		return dst, false
	}
	m := mes
	if m < 1 {
		m = 1
	}
	if m > 12 {
		m = 12
	}
	angle := 2 * math.Pi * float64(m-1) / 12
	dst = append(dst,
		float32(anio),
		float32(mes),
		float32(ubigeo/10000),
		float32(ubigeo/100),
		float32(ubigeo),
		float32(math.Log1p(d.AvgMonthly)),
		float32(p.Seasonality[m-1]),
		float32(math.Sin(angle)),
		float32(math.Cos(angle)),
	)
	for i := 0; i < MaxClasses; i++ {
		v := 0.0
		if d.ClassShare != nil && i < len(d.ClassShare) {
			v = d.ClassShare[i]
		}
		dst = append(dst, float32(v))
	}
	lag := p.lagShares(ubigeo, anio, mes)
	for i := 0; i < MaxClasses; i++ {
		v := 0.0
		if i < len(lag) {
			v = lag[i]
		}
		dst = append(dst, float32(v))
	}
	yoy := p.yoyShares(ubigeo, anio, mes)
	for i := 0; i < MaxClasses; i++ {
		v := 0.0
		if i < len(yoy) {
			v = yoy[i]
		}
		dst = append(dst, float32(v))
	}
	return dst, true
}

func (p *Prepared) Matrix(idx []int) (x []float32, y []uint8, w []float32) {
	nf := NumFeatures()
	x = make([]float32, 0, len(idx)*nf)
	y = make([]uint8, len(idx))
	w = make([]float32, len(idx))
	for j, i := range idx {
		s := &p.Samples[i]
		x, _ = p.Features(s.Ubigeo, s.Anio, s.Mes, x)
		y[j] = s.Majority
		w[j] = float32(s.Total)
	}
	return x, y, w
}

type Aggregates struct {
	TotalDenuncias   int64                       `json:"total_denuncias"`
	Registros        int                         `json:"registros"`
	PorModalidad     map[string]int64            `json:"por_modalidad"`
	PorAnio          map[int]int64               `json:"por_anio"`
	PorMes           [12]int64                   `json:"por_mes"`
	PorDpto          map[string]int64            `json:"por_dpto"`
	PorDptoModalidad map[string]map[string]int64 `json:"por_dpto_modalidad"`
	TopDistritos     []DistrictTotal             `json:"top_distritos"`
}

type DistrictTotal struct {
	Ubigeo int    `json:"ubigeo"`
	Dpto   string `json:"dpto"`
	Prov   string `json:"prov"`
	Dist   string `json:"dist"`
	Total  int64  `json:"total"`
}

type partial struct {
	total        int64
	porModalidad map[string]int64
	porAnio      map[int]int64
	porMes       [12]int64
	porDpto      map[string]int64
	porDptoMod   map[string]map[string]int64
	porDistrito  map[int]int64
}

func aggregate(records []Record, districts map[int]*District, workers int) *Aggregates {
	parts := make([]partial, workers)
	var wg sync.WaitGroup
	step := (len(records) + workers - 1) / workers
	for w := 0; w < workers; w++ {
		lo, hi := w*step, min((w+1)*step, len(records))
		if lo >= hi {
			continue
		}
		wg.Add(1)
		go func(pt *partial, seg []Record) {
			defer wg.Done()
			pt.porModalidad = map[string]int64{}
			pt.porAnio = map[int]int64{}
			pt.porDpto = map[string]int64{}
			pt.porDptoMod = map[string]map[string]int64{}
			pt.porDistrito = map[int]int64{}
			for i := range seg {
				r := &seg[i]
				c := int64(r.Cantidad)
				pt.total += c
				pt.porModalidad[r.Modalidad] += c
				pt.porAnio[r.Anio] += c
				pt.porMes[r.Mes-1] += c
				pt.porDpto[r.Dpto] += c
				m := pt.porDptoMod[r.Dpto]
				if m == nil {
					m = map[string]int64{}
					pt.porDptoMod[r.Dpto] = m
				}
				m[r.Modalidad] += c
				pt.porDistrito[r.Ubigeo] += c
			}
		}(&parts[w], records[lo:hi])
	}
	wg.Wait()

	agg := &Aggregates{
		Registros:        len(records),
		PorModalidad:     map[string]int64{},
		PorAnio:          map[int]int64{},
		PorDpto:          map[string]int64{},
		PorDptoModalidad: map[string]map[string]int64{},
	}
	porDistrito := map[int]int64{}
	for _, pt := range parts {
		agg.TotalDenuncias += pt.total
		for k, v := range pt.porModalidad {
			agg.PorModalidad[k] += v
		}
		for k, v := range pt.porAnio {
			agg.PorAnio[k] += v
		}
		for i, v := range pt.porMes {
			agg.PorMes[i] += v
		}
		for k, v := range pt.porDpto {
			agg.PorDpto[k] += v
		}
		for dpto, mods := range pt.porDptoMod {
			m := agg.PorDptoModalidad[dpto]
			if m == nil {
				m = map[string]int64{}
				agg.PorDptoModalidad[dpto] = m
			}
			for k, v := range mods {
				m[k] += v
			}
		}
		for k, v := range pt.porDistrito {
			porDistrito[k] += v
		}
	}
	for u, total := range porDistrito {
		d := districts[u]
		agg.TopDistritos = append(agg.TopDistritos, DistrictTotal{Ubigeo: u, Dpto: d.Dpto, Prov: d.Prov, Dist: d.Dist, Total: total})
	}
	slices.SortFunc(agg.TopDistritos, func(a, b DistrictTotal) int {
		if a.Total != b.Total {
			if a.Total > b.Total {
				return -1
			}
			return 1
		}
		return a.Ubigeo - b.Ubigeo
	})
	if len(agg.TopDistritos) > 20 {
		agg.TopDistritos = agg.TopDistritos[:20]
	}
	return agg
}

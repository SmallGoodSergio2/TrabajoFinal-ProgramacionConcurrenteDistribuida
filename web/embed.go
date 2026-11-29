package web

import "embed"

//go:embed index.html css/* js/* data/* img/*
var FS embed.FS

package main

import (
	"context"
	"flag"
	"fmt"
	"os"
	"time"

	"github.com/benditandayusaputra/paperhouse/apps/api/internal/domain"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/repository/postgres"
)

func main() {
	anchor := flag.String("anchor", time.Now().Format(domain.DateLayout), "demo date (YYYY-MM-DD) that the data is arranged around")
	reset := flag.Bool("reset", false, "delete existing data first (signing keys are kept)")
	flag.Parse()
	day, err := time.Parse(domain.DateLayout, *anchor)
	if err != nil {
		fail(fmt.Errorf("-anchor: %w", err))
	}
	ctx := context.Background()
	url := os.Getenv("DATABASE_URL")
	if url == "" {
		fail(fmt.Errorf("DATABASE_URL is required"))
	}
	if err := postgres.MigrateUp(url); err != nil {
		fail(err)
	}
	pool, err := postgres.NewPool(ctx, url)
	if err != nil {
		fail(err)
	}
	defer pool.Close()
	if err := Seed(ctx, pool, day, *reset); err != nil {
		fail(err)
	}
	fmt.Printf("Seeded synthetic demo data around %s.\n", day.Format(domain.DateLayout))
}

func fail(err error) {
	fmt.Fprintln(os.Stderr, "seed:", err)
	os.Exit(1)
}

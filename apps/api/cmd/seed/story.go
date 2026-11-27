package main

import (
	"context"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/benditandayusaputra/paperhouse/apps/api/internal/domain"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/platform/clock"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/platform/signer"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/repository/postgres"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/usecase/agreements"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/usecase/keys"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/usecase/logbook"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/usecase/portfolio"
)

type week struct {
	role, description string
}

var weeks = []week{
	{"investigation", "Drafted survey questions and pilot-tested them with 5 students"},
	{"investigation", "Ran the travel survey at two campus gates and logged 64 responses"},
	{"data_curation", "Cleaned survey responses and merged them with the GPS logger exports"},
	{"investigation", "Handed out GPS loggers to 12 volunteers and checked the first uploads"},
	{"data_curation", "Removed duplicate trips and documented the cleaning steps"},
	{"visualization", "Drew route maps for 3 commuting corridors"},
	{"data_curation", "Prepared the cleaned dataset for the data chapter"},
	{"investigation", "Interviewed four commuters from Bekasi about their routes"},
}

func bootstrapKeys(ctx context.Context, pool *pgxpool.Pool, sign *signer.Signer) error {
	var list []domain.SigningKey
	for _, k := range sign.PublicKeys() {
		list = append(list, domain.SigningKey{KeyID: k.KeyID, Algorithm: k.Algorithm, PublicKey: k.Bytes, Fingerprint: k.Fingerprint})
	}
	return keys.NewService(postgres.NewSigningKeys(pool)).Bootstrap(ctx, list)
}

func story(ctx context.Context, pool *pgxpool.Pool, sign *signer.Signer, start time.Time, baseURL string) error {
	if err := bootstrapKeys(ctx, pool, sign); err != nil {
		return err
	}
	clk := &clock.Fixed{}
	at := func(day int, hour int) { clk.At = start.AddDate(0, 0, day).Add(time.Duration(hour) * time.Hour) }
	tx := postgres.NewTxManager(pool)
	notify, audit := postgres.NewNotifications(pool), postgres.NewAudit(pool)
	agreementRepo := postgres.NewAgreements(pool)
	agree := &agreements.Service{Repo: agreementRepo, Notify: notify, Audit: audit, Signer: sign, Tx: tx, Clock: clk}
	book := &logbook.Service{Repo: postgres.NewLogbook(pool), Agreements: agreementRepo, Files: postgres.NewFiles(pool),
		Notify: notify, Audit: audit, Signer: sign, Tx: tx, Clock: clk}
	folio := &portfolio.Service{Repo: postgres.NewPortfolios(pool), Entries: postgres.NewLogbook(pool), Agreements: agreementRepo,
		Users: postgres.NewUsers(pool), Keys: postgres.NewSigningKeys(pool), Audit: audit, Signer: sign, Tx: tx, Clock: clk, BaseURL: baseURL,
		NewSlug: func(string) string { return "nadia-putri-7f3k9q" }}

	owner := domain.Actor{UserID: rina, Caps: domain.Capabilities{Owner: true}}
	student := domain.Actor{UserID: people[0].id, Caps: domain.Capabilities{Student: true}}
	agreementID := id("000000000401")
	version := func(hours int) domain.AgreementVersion {
		return domain.AgreementVersion{
			Roles:        []domain.RoleDegree{{Role: "investigation", Degree: "lead"}, {Role: "data_curation", Degree: "equal"}, {Role: "visualization", Degree: "supporting"}},
			HoursPerWeek: hours, StartDate: start, EndDate: start.AddDate(0, 0, 55),
			Recognition: domain.Recognition{Acknowledgement: true, CoauthorCondition: "if the data chapter is published"},
		}
	}
	steps := []func() error{
		func() error { at(-2, 5); _, err := agree.SaveDraft(ctx, owner, agreementID, version(8)); return err },
		func() error { at(-2, 6); _, err := agree.Send(ctx, owner, agreementID, 1); return err },
		func() error {
			at(-2, 11)
			_, err := agree.RequestChange(ctx, student, agreementID, 1, "Lowered so it fits around midterms.")
			return err
		},
		func() error { at(-1, 2); _, err := agree.SaveDraft(ctx, owner, agreementID, version(6)); return err },
		func() error { at(-1, 3); _, err := agree.Send(ctx, owner, agreementID, 2); return err },
		func() error { at(-1, 5); _, err := agree.Approve(ctx, student, agreementID, 2); return err },
	}
	for i, step := range steps {
		if err := step(); err != nil {
			return fmt.Errorf("agreement step %d: %w", i+1, err)
		}
	}

	entryIDs := make([]string, len(weeks))
	for i, w := range weeks {
		weekStart := 7 * i
		at(weekStart+2, 2)
		e, err := book.Create(ctx, student, agreementID, domain.EntryVersion{
			WorkDate: start.AddDate(0, 0, weekStart+1), Minutes: 360, Role: w.role, Description: w.description,
		}, true)
		if err != nil {
			return fmt.Errorf("week %d entry: %w", i+1, err)
		}
		entryIDs[i] = e.ID
		switch {
		case i < 6:
			at(weekStart+3, 3)
			_, err = book.Verify(ctx, owner, e.ID)
		case i == 6:
			at(weekStart+3, 4)
			_, err = book.Return(ctx, owner, e.ID, "Please attach the cleaned CSV.")
		}
		if err != nil {
			return fmt.Errorf("week %d review: %w", i+1, err)
		}
		if i == 5 {
			at(weekStart+5, 2)
			if _, err := folio.SetPublicEntries(ctx, student, entryIDs[:6]); err != nil {
				return fmt.Errorf("public entries: %w", err)
			}
			if _, err := folio.Sign(ctx, student); err != nil {
				return fmt.Errorf("sign portfolio: %w", err)
			}
		}
	}
	return nil
}

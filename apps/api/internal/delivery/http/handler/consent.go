package handler

import (
	"bytes"
	"encoding/csv"
	"time"

	"github.com/gofiber/fiber/v3"

	"github.com/benditandayusaputra/paperhouse/apps/api/internal/domain"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/platform/clock"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/usecase/consent"
)

type Consent struct {
	Service *consent.Service
	Clock   clock.Clock
}

type consentTextDTO struct {
	Version      string `json:"version"`
	Why          string `json:"why"`
	WhatWeRecord string `json:"whatWeRecord"`
	Retention    string `json:"retention"`
	Rights       string `json:"rights"`
	RetainUntil  string `json:"retainUntil,omitempty"`
}

type sessionDTO struct {
	ID             string         `json:"id"`
	NeedID         string         `json:"needId"`
	Slug           string         `json:"slug"`
	Topic          string         `json:"topic"`
	Place          string         `json:"place,omitempty"`
	IsOnline       bool           `json:"isOnline"`
	OnlineLink     string         `json:"onlineLink,omitempty"`
	StartsAt       time.Time      `json:"startsAt"`
	EndsAt         time.Time      `json:"endsAt"`
	Slots          int            `json:"slots"`
	Status         string         `json:"status"`
	Consent        consentTextDTO `json:"consent"`
	ConsentedCount int            `json:"consentedCount"`
	ConsentURL     string         `json:"consentUrl"`
}

func (h Consent) toSession(s domain.InformantSession) sessionDTO {
	return sessionDTO{
		ID: s.ID, NeedID: s.NeedID, Slug: s.Slug, Topic: s.Topic, Place: s.Place, IsOnline: s.IsOnline, OnlineLink: s.OnlineLink,
		StartsAt: s.StartsAt.UTC(), EndsAt: s.EndsAt.UTC(), Slots: s.Slots, Status: s.Status, ConsentedCount: s.ConsentedCount,
		Consent: consentTextDTO{Version: s.Consent.Version, Why: s.Consent.Why, WhatWeRecord: s.Consent.Record, Retention: s.Consent.Retention,
			Rights: s.Consent.Rights, RetainUntil: s.RetainUntil.Format(domain.DateLayout)},
		ConsentURL: h.Service.ConsentURL(s.Slug),
	}
}

type sessionInput struct {
	NeedID     string    `json:"needId"`
	Topic      string    `json:"topic"`
	Place      string    `json:"place"`
	IsOnline   bool      `json:"isOnline"`
	OnlineLink string    `json:"onlineLink"`
	StartsAt   time.Time `json:"startsAt"`
	EndsAt     time.Time `json:"endsAt"`
	Slots      int       `json:"slots"`
	Status     string    `json:"status"`
	Consent    struct {
		Version      string `json:"version"`
		Why          string `json:"why"`
		WhatWeRecord string `json:"whatWeRecord"`
		Retention    string `json:"retention"`
		Rights       string `json:"rights"`
		RetainUntil  string `json:"retainUntil"`
	} `json:"consent"`
}

func (in sessionInput) toDomain() (domain.InformantSession, error) {
	s := domain.InformantSession{
		NeedID: in.NeedID, Topic: in.Topic, Place: in.Place, IsOnline: in.IsOnline, OnlineLink: in.OnlineLink,
		StartsAt: in.StartsAt, EndsAt: in.EndsAt, Slots: in.Slots, Status: in.Status,
		Consent: domain.ConsentText{Version: in.Consent.Version, Why: in.Consent.Why, Record: in.Consent.WhatWeRecord,
			Retention: in.Consent.Retention, Rights: in.Consent.Rights},
	}
	if in.Consent.RetainUntil != "" {
		t, err := time.Parse(domain.DateLayout, in.Consent.RetainUntil)
		if err != nil {
			return s, domain.Validation(map[string]string{"consent.retainUntil": "Use a date like 2026-12-31."})
		}
		s.RetainUntil = t
	}
	return s, nil
}

func (h Consent) Sessions(c fiber.Ctx) error {
	id, err := idParam(c, "projectId")
	if err != nil {
		return err
	}
	list, err := h.Service.Sessions(c.Context(), ActorOf(c), id)
	if err != nil {
		return err
	}
	out := make([]sessionDTO, len(list))
	for i, s := range list {
		out[i] = h.toSession(s)
	}
	return Data(c, fiber.StatusOK, out)
}

func (h Consent) CreateSession(c fiber.Ctx) error {
	id, err := idParam(c, "projectId")
	if err != nil {
		return err
	}
	var in sessionInput
	if err := bind(c, &in); err != nil {
		return err
	}
	s, err := in.toDomain()
	if err != nil {
		return err
	}
	created, err := h.Service.CreateSession(c.Context(), ActorOf(c), id, s)
	if err != nil {
		return err
	}
	return Data(c, fiber.StatusCreated, h.toSession(created))
}

func (h Consent) UpdateSession(c fiber.Ctx) error {
	id, err := idParam(c, "sessionId")
	if err != nil {
		return err
	}
	var in sessionInput
	if err := bind(c, &in); err != nil {
		return err
	}
	s, err := in.toDomain()
	if err != nil {
		return err
	}
	updated, err := h.Service.UpdateSession(c.Context(), ActorOf(c), id, s)
	if err != nil {
		return err
	}
	return Data(c, fiber.StatusOK, h.toSession(updated))
}

type consentRecordDTO struct {
	Code         string     `json:"code"`
	SessionTopic string     `json:"sessionTopic"`
	AgreedAt     time.Time  `json:"agreedAt"`
	Status       string     `json:"status"`
	WithdrawnAt  *time.Time `json:"withdrawnAt,omitempty"`
	DeleteBy     string     `json:"deleteBy,omitempty"`
}

func toRecord(r domain.Consent) consentRecordDTO {
	return consentRecordDTO{Code: r.Code, SessionTopic: r.Session.Topic, AgreedAt: r.AgreedAt.UTC(), Status: r.Status(),
		WithdrawnAt: utc(r.WithdrawnAt), DeleteBy: formatDate(r.DeleteBy)}
}

func (h Consent) Consents(c fiber.Ctx) error {
	id, err := idParam(c, "projectId")
	if err != nil {
		return err
	}
	list, err := h.Service.Consents(c.Context(), ActorOf(c), id, c.Query("status"))
	if err != nil {
		return err
	}
	out := make([]consentRecordDTO, len(list))
	for i, r := range list {
		out[i] = toRecord(r)
	}
	return Data(c, fiber.StatusOK, out)
}

func (h Consent) ConsentsCSV(c fiber.Ctx) error {
	id, err := idParam(c, "projectId")
	if err != nil {
		return err
	}
	list, err := h.Service.Consents(c.Context(), ActorOf(c), id, c.Query("status"))
	if err != nil {
		return err
	}
	var buf bytes.Buffer
	w := csv.NewWriter(&buf)
	_ = w.Write([]string{"code", "session", "agreed_at", "status", "withdrawn_at", "delete_by"})
	for _, r := range list {
		rec := toRecord(r)
		withdrawn := ""
		if rec.WithdrawnAt != nil {
			withdrawn = rec.WithdrawnAt.Format(time.RFC3339)
		}
		_ = w.Write([]string{rec.Code, csvCell(rec.SessionTopic), rec.AgreedAt.Format(time.RFC3339), rec.Status, withdrawn, rec.DeleteBy})
	}
	w.Flush()
	if err := w.Error(); err != nil {
		return err
	}
	c.Set(fiber.HeaderContentType, "text/csv; charset=utf-8")
	c.Set(fiber.HeaderContentDisposition, `attachment; filename="paperhouse-consents-`+clock.Day(h.Clock.Now()).Format(domain.DateLayout)+`.csv"`)
	c.Set(fiber.HeaderCacheControl, "no-store")
	return c.Send(buf.Bytes())
}

func (h Consent) PublicSession(c fiber.Ctx) error {
	slug, err := slugParam(c)
	if err != nil {
		return err
	}
	pub, err := h.Service.PublicSession(c.Context(), slug)
	if err != nil {
		return err
	}
	s := pub.Session
	return Data(c, fiber.StatusOK, fiber.Map{
		"slug":            s.Slug,
		"project":         fiber.Map{"title": pub.Project.Title},
		"owner":           fiber.Map{"name": pub.Project.Owner.Name, "initials": domain.User{Name: pub.Project.Owner.Name}.Initials(), "title": pub.Project.Owner.Title},
		"topic":           s.Topic,
		"durationMinutes": s.DurationMinutes(),
		"consent":         consentTextDTO{Version: s.Consent.Version, Why: s.Consent.Why, WhatWeRecord: s.Consent.Record, Retention: s.Consent.Retention, Rights: s.Consent.Rights},
		"slotsLeft":       s.SlotsLeft(),
	})
}

type receiptSessionDTO struct {
	Topic      string    `json:"topic"`
	StartsAt   time.Time `json:"startsAt"`
	EndsAt     time.Time `json:"endsAt"`
	Place      string    `json:"place,omitempty"`
	OnlineLink string    `json:"onlineLink,omitempty"`
	OwnerName  string    `json:"ownerName"`
	OwnerEmail string    `json:"ownerEmail"`
}

type receiptDTO struct {
	ReceiptToken   string             `json:"receiptToken,omitempty"`
	ReceiptURL     string             `json:"receiptUrl,omitempty"`
	Code           string             `json:"code"`
	Status         string             `json:"status"`
	AgreedAt       time.Time          `json:"agreedAt"`
	ConsentVersion string             `json:"consentVersion"`
	WithdrawnAt    *time.Time         `json:"withdrawnAt,omitempty"`
	DeleteBy       string             `json:"deleteBy,omitempty"`
	Session        *receiptSessionDTO `json:"session,omitempty"`
}

func (h Consent) toReceipt(r domain.Consent, token string) receiptDTO {
	out := receiptDTO{Code: r.Code, Status: r.Status(), AgreedAt: r.AgreedAt.UTC(), ConsentVersion: r.ConsentVersion,
		WithdrawnAt: utc(r.WithdrawnAt), DeleteBy: formatDate(r.DeleteBy)}
	if token != "" {
		out.ReceiptToken, out.ReceiptURL = token, h.Service.ReceiptURL(token)
	}
	if r.Status() == domain.ConsentConsented {
		out.Session = &receiptSessionDTO{Topic: r.Session.Topic, StartsAt: r.Session.StartsAt.UTC(), EndsAt: r.Session.EndsAt.UTC(),
			Place: r.Session.Place, OnlineLink: r.Session.OnlineLink, OwnerName: r.OwnerName, OwnerEmail: r.OwnerEmail}
	}
	return out
}

func (h Consent) Give(c fiber.Ctx) error {
	slug, err := slugParam(c)
	if err != nil {
		return err
	}
	var in struct {
		Agree          bool   `json:"agree"`
		ConsentVersion string `json:"consentVersion"`
	}
	if err := bind(c, &in); err != nil {
		return err
	}
	r, token, err := h.Service.Give(c.Context(), slug, in.Agree, in.ConsentVersion)
	if err != nil {
		return err
	}
	c.Set(fiber.HeaderCacheControl, "no-store")
	return Data(c, fiber.StatusCreated, h.toReceipt(r, token))
}

func (h Consent) Receipt(c fiber.Ctx) error {
	r, err := h.Service.Receipt(c.Context(), c.Params("token"))
	if err != nil {
		return err
	}
	c.Set(fiber.HeaderCacheControl, "no-store")
	return Data(c, fiber.StatusOK, h.toReceipt(r, ""))
}

func (h Consent) Withdraw(c fiber.Ctx) error {
	r, err := h.Service.Withdraw(c.Context(), c.Params("token"))
	if err != nil {
		return err
	}
	c.Set(fiber.HeaderCacheControl, "no-store")
	return Data(c, fiber.StatusOK, h.toReceipt(r, ""))
}

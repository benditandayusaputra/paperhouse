package handler

import (
	"strings"
	"time"

	"github.com/gofiber/fiber/v3"

	"github.com/benditandayusaputra/paperhouse/apps/api/internal/domain"
	"github.com/benditandayusaputra/paperhouse/apps/api/internal/usecase/funding"
)

type Funding struct {
	Service *funding.Service
	Cookies Cookies
}

type fundingGoalDTO struct {
	ID           string `json:"id"`
	NeedID       string `json:"needId"`
	Title        string `json:"title"`
	Purpose      string `json:"purpose"`
	TargetAmount int64  `json:"targetAmount"`
	OpenUntil    string `json:"openUntil"`
	Status       string `json:"status"`
	Pledged      int64  `json:"pledged"`
	Percent      int    `json:"percent"`
	Remaining    int64  `json:"remaining"`
	Supporters   int    `json:"supporters"`
	Simulation   bool   `json:"simulation"`
}

func toGoal(g domain.FundingGoal) fundingGoalDTO {
	p := g.Progress()
	return fundingGoalDTO{
		ID: g.ID, NeedID: g.NeedID, Title: g.Title, Purpose: g.Purpose, TargetAmount: g.TargetAmount,
		OpenUntil: g.OpenUntil.Format(domain.DateLayout), Status: g.Status,
		Pledged: p.Pledged, Percent: p.Percent, Remaining: p.Remaining, Supporters: p.Supporters, Simulation: true,
	}
}

type goalInput struct {
	NeedID       string `json:"needId"`
	Title        string `json:"title"`
	Purpose      string `json:"purpose"`
	TargetAmount int64  `json:"targetAmount"`
	OpenUntil    string `json:"openUntil"`
	Status       string `json:"status"`
}

func (in goalInput) toDomain() (domain.FundingGoal, error) {
	g := domain.FundingGoal{NeedID: in.NeedID, Title: in.Title, Purpose: in.Purpose, TargetAmount: in.TargetAmount, Status: in.Status}
	if in.OpenUntil != "" {
		t, err := time.Parse(domain.DateLayout, in.OpenUntil)
		if err != nil {
			return g, domain.Validation(map[string]string{"openUntil": "Use a date like 2026-12-31."})
		}
		g.OpenUntil = t
	}
	return g, nil
}

func (h Funding) Goals(c fiber.Ctx) error {
	id, err := idParam(c, "projectId")
	if err != nil {
		return err
	}
	list, err := h.Service.Goals(c.Context(), ActorOf(c), id)
	if err != nil {
		return err
	}
	out := make([]fundingGoalDTO, len(list))
	for i, g := range list {
		out[i] = toGoal(g)
	}
	return Data(c, fiber.StatusOK, out)
}

func (h Funding) CreateGoal(c fiber.Ctx) error {
	id, err := idParam(c, "projectId")
	if err != nil {
		return err
	}
	var in goalInput
	if err := bind(c, &in); err != nil {
		return err
	}
	g, err := in.toDomain()
	if err != nil {
		return err
	}
	created, err := h.Service.CreateGoal(c.Context(), ActorOf(c), id, g)
	if err != nil {
		return err
	}
	return Data(c, fiber.StatusCreated, toGoal(created))
}

func (h Funding) UpdateGoal(c fiber.Ctx) error {
	id, err := idParam(c, "goalId")
	if err != nil {
		return err
	}
	var in goalInput
	if err := bind(c, &in); err != nil {
		return err
	}
	g, err := in.toDomain()
	if err != nil {
		return err
	}
	updated, err := h.Service.UpdateGoal(c.Context(), ActorOf(c), id, g)
	if err != nil {
		return err
	}
	return Data(c, fiber.StatusOK, toGoal(updated))
}

type pledgeDTO struct {
	ID            string    `json:"id"`
	Amount        int64     `json:"amount"`
	DisplayName   string    `json:"displayName"`
	Initials      string    `json:"initials"`
	SupporterType string    `json:"supporterType"`
	Message       string    `json:"message,omitempty"`
	CreatedAt     time.Time `json:"createdAt"`
	Simulation    bool      `json:"simulation"`
}

func (h Funding) Pledges(c fiber.Ctx) error {
	id, err := idParam(c, "goalId")
	if err != nil {
		return err
	}
	list, err := h.Service.Pledges(c.Context(), ActorOf(c), id)
	if err != nil {
		return err
	}
	out := make([]pledgeDTO, len(list))
	for i, p := range list {
		name := p.PublicName()
		out[i] = pledgeDTO{ID: p.ID, Amount: p.Amount, DisplayName: name, Initials: domain.User{Name: name}.Initials(),
			SupporterType: p.SupporterType, Message: p.Message, CreatedAt: p.CreatedAt.UTC(), Simulation: true}
	}
	return Data(c, fiber.StatusOK, out)
}

func (h Funding) PublicGoal(c fiber.Ctx) error {
	id, err := idParam(c, "goalId")
	if err != nil {
		return err
	}
	g, err := h.Service.PublicGoal(c.Context(), id)
	if err != nil {
		return err
	}
	return Data(c, fiber.StatusOK, toGoal(g))
}

func (h Funding) Pledge(c fiber.Ctx) error {
	id, err := idParam(c, "goalId")
	if err != nil {
		return err
	}
	var in struct {
		Amount                int64  `json:"amount"`
		DisplayName           string `json:"displayName"`
		Anonymous             bool   `json:"anonymous"`
		SupporterType         string `json:"supporterType"`
		Message               string `json:"message"`
		AcknowledgeSimulation bool   `json:"acknowledgeSimulation"`
	}
	if err := bind(c, &in); err != nil {
		return err
	}
	g, err := h.Service.Pledge(c.Context(), id, domain.Pledge{
		Amount: in.Amount, DisplayName: in.DisplayName, Anonymous: in.Anonymous,
		SupporterType: strings.TrimSpace(in.SupporterType), Message: in.Message, IPHash: h.Cookies.Meta(c).IPHash,
	}, in.AcknowledgeSimulation)
	if err != nil {
		return err
	}
	return Data(c, fiber.StatusCreated, toGoal(g))
}

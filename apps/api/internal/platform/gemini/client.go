package gemini

import (
	"context"
	"encoding/json"
	"errors"
	"time"

	"google.golang.org/genai"

	"github.com/benditandayusaputra/paperhouse/apps/api/internal/domain"
)

type Client struct {
	client *genai.Client
	model  string
}

func New(ctx context.Context, apiKey, model string) (*Client, error) {
	timeout := 20 * time.Second
	c, err := genai.NewClient(ctx, &genai.ClientConfig{
		APIKey: apiKey, Backend: genai.BackendGeminiAPI, HTTPOptions: genai.HTTPOptions{Timeout: &timeout, APIVersion: "v1beta"},
	})
	if err != nil {
		return nil, err
	}
	return &Client{client: c, model: model}, nil
}

func (c *Client) Model() string { return c.model }

func fieldSchema(value *genai.Schema) *genai.Schema {
	value.Nullable = genai.Ptr(true)
	return &genai.Schema{
		Type: genai.TypeObject,
		Properties: map[string]*genai.Schema{
			"value":         value,
			"sourcePhrase":  {Type: genai.TypeString},
			"missingReason": {Type: genai.TypeString},
		},
		Required: []string{"value", "sourcePhrase", "missingReason"},
	}
}

func draftSchema() *genai.Schema {
	str := func() *genai.Schema { return &genai.Schema{Type: genai.TypeString} }
	num := func() *genai.Schema { return &genai.Schema{Type: genai.TypeInteger} }
	list := func() *genai.Schema {
		return &genai.Schema{Type: genai.TypeArray, Items: &genai.Schema{Type: genai.TypeString}}
	}
	props := map[string]*genai.Schema{
		"type":  fieldSchema(&genai.Schema{Type: genai.TypeString, Enum: []string{"assistant", "informant", "funds", "resources"}}),
		"title": fieldSchema(str()), "creditRoles": fieldSchema(list()), "skills": fieldSchema(list()),
		"hoursPerWeek": fieldSchema(num()), "durationWeeks": fieldSchema(num()), "slots": fieldSchema(num()),
		"applyBy": fieldSchema(str()), "startDate": fieldSchema(str()), "informantTarget": fieldSchema(num()),
		"sessionMinutes": fieldSchema(num()), "informantMode": fieldSchema(str()),
		"resourceItem": fieldSchema(str()), "resourceQtyNeeded": fieldSchema(num()),
	}
	required := make([]string, 0, len(props))
	for k := range props {
		required = append(required, k)
	}
	return &genai.Schema{Type: genai.TypeObject, Properties: props, Required: required}
}

func retryable(err error) bool {
	var apiErr genai.APIError
	if errors.As(err, &apiErr) {
		return apiErr.Code >= 500
	}
	var apiErrPtr *genai.APIError
	return errors.As(err, &apiErrPtr) && apiErrPtr.Code >= 500
}

func (c *Client) Draft(ctx context.Context, redacted string) (domain.ModelDraft, error) {
	config := &genai.GenerateContentConfig{
		SystemInstruction: genai.NewContentFromText(SystemInstruction(), genai.RoleUser),
		Temperature:       genai.Ptr[float32](0.2),
		ResponseMIMEType:  "application/json",
		ResponseSchema:    draftSchema(),
	}
	var resp *genai.GenerateContentResponse
	var err error
	for attempt := 0; attempt < 2; attempt++ {
		resp, err = c.client.Models.GenerateContent(ctx, c.model, genai.Text(redacted), config)
		if err == nil || !retryable(err) {
			break
		}
	}
	if err != nil {
		return domain.ModelDraft{}, err
	}
	var d domain.ModelDraft
	if err := json.Unmarshal([]byte(resp.Text()), &d); err != nil {
		return domain.ModelDraft{}, err
	}
	return d, nil
}

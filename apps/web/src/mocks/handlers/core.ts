import { http, HttpResponse } from "msw";
import { mockConfig, personas, type Persona } from "../fixtures";

let current: Persona = "student";

export function setMockPersona(persona: Persona) {
  current = persona;
}

const api = (path: string) => `*/api/v1${path}`;

export const handlers = [
  http.get(api("/config"), () => HttpResponse.json({ data: mockConfig })),
  http.get(api("/me"), () => HttpResponse.json({ data: personas[current] })),
  http.post(api("/auth/demo"), async ({ request }) => {
    const { persona } = (await request.json()) as { persona: Persona };
    if (!(persona in personas)) {
      return HttpResponse.json(
        {
          error: {
            code: "validation_failed",
            message: "Choose a demo account.",
            requestId: "mock",
          },
        },
        { status: 422 },
      );
    }
    setMockPersona(persona);
    return HttpResponse.json({ data: personas[persona] });
  }),
  http.get(api("/notifications"), () =>
    HttpResponse.json({ data: [], meta: { page: 1, pageSize: 20, total: 0, unread: 0 } }),
  ),
  http.post(api("/notifications/read"), () => new HttpResponse(null, { status: 204 })),
  http.post(api("/auth/refresh"), () => new HttpResponse(null, { status: 204 })),
  http.post(api("/auth/logout"), () => new HttpResponse(null, { status: 204 })),
];

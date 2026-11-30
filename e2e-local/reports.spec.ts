import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const admin = {
  id: "11111111-1111-4111-8111-111111111111",
  name: "Admin sintético",
  email: "admin@example.test",
  role: "ADMIN",
};
const baseline = {
  period: {
    dateFrom: "2026-11-01",
    dateTo: "2026-11-01",
    timezone: "America/Sao_Paulo",
  },
  summary: {
    totalEntries: 8,
    waiting: 1,
    called: 0,
    inProgress: 1,
    completed: 5,
    cancelled: 1,
    averageWaitSeconds: 0,
    measuredWaits: 3,
  },
  bySeverity: [
    { severity: "VERMELHO", count: 1 },
    { severity: "AMARELO", count: 3 },
    { severity: "VERDE", count: 4 },
  ],
  doctors: [
    {
      doctorId: "22222222-2222-4222-8222-222222222222",
      name: "Dra. Helena",
      completed: 3,
      averageAttendanceSeconds: 600,
    },
    {
      doctorId: "33333333-3333-4333-8333-333333333333",
      name: "Dr. Marcos",
      completed: 2,
      averageAttendanceSeconds: null,
    },
  ],
};

async function signInAsAdmin(
  page: Page,
  reportHandler: (route: import("@playwright/test").Route) => Promise<void>,
) {
  await page.route("**/api/v1/**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace("/api/v1", "");
    if (path === "/auth/login" && request.method() === "POST")
      return route.fulfill({
        json: {
          accessToken: "synthetic-token",
          tokenType: "Bearer",
          expiresIn: 900,
          user: admin,
        },
      });
    if (path === "/auth/me" && request.method() === "GET")
      return route.fulfill({ json: admin });
    if (path === "/auth/logout" && request.method() === "POST")
      return route.fulfill({ status: 204, body: "" });
    if (path === "/admin/reports" && request.method() === "GET")
      return reportHandler(route);
    return route.fulfill({
      status: 503,
      json: { error: { code: "UNEXPECTED_TEST_REQUEST", message: path } },
    });
  });
  await page.goto("/login");
  await page.getByLabel("E-mail", { exact: true }).fill(admin.email);
  await page.getByLabel("Senha", { exact: true }).fill("senha-sintetica");
  await page.getByRole("button", { name: "Entrar no sistema" }).click();
  await expect(page).toHaveURL("/admin");
  await page.evaluate(() => {
    history.pushState({}, "", "/admin/relatorios");
    dispatchEvent(new PopStateEvent("popstate"));
  });
  await expect(page).toHaveURL("/admin/relatorios");
}

async function generate(page: Page, from = "2026-11-01", to = "2026-11-01") {
  await page.getByLabel("Data inicial").fill(from);
  await page.getByLabel("Data final").fill(to);
  await page
    .getByRole("button", { name: /Gerar relatório|Atualizar relatório/ })
    .click();
}

test("mostra os indicadores disponíveis, preserva zeros e nulls e envia período de um dia", async ({
  page,
}) => {
  const periods: URLSearchParams[] = [];
  await signInAsAdmin(page, async (route) => {
    periods.push(new URL(route.request().url()).searchParams);
    await route.fulfill({ json: baseline });
  });
  await generate(page);
  await expect(
    page.getByRole("heading", { name: "Visão geral" }),
  ).toBeVisible();
  await expect(
    page.getByText("Período consultado: 01/11/2026 a 01/11/2026"),
  ).toBeVisible();
  await expect(page.locator(".operational-kpi span").nth(1)).toHaveText(
    "Atendimentos finalizados",
  );
  await expect(
    page.getByText("Entradas canceladas", { exact: true }),
  ).toBeVisible();
  await expect(page.getByText("Entradas aguardando: 1")).toBeVisible();
  await expect(page.getByText("Entradas chamadas: 0")).toBeVisible();
  await expect(page.getByText("Em atendimento: 1")).toBeVisible();
  await expect(page.getByText("0 min", { exact: true })).toBeVisible();
  await expect(
    page.getByText("Sem amostras válidas", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("table", {
      name: "Atendimentos finalizados e tempo médio de atendimento por médico",
    }),
  ).toContainText("Dra. Helena");
  await expect(
    page.getByRole("table", {
      name: "Atendimentos finalizados e tempo médio de atendimento por médico",
    }),
  ).toContainText("Dr. Marcos");
  expect(periods).toHaveLength(1);
  expect(periods[0].get("dateFrom")).toBe("2026-11-01");
  expect(periods[0].get("dateTo")).toBe("2026-11-01");
});

test("mantém tabelas acessíveis e sem overflow horizontal em viewport mobile", async ({
  page,
}) => {
  await signInAsAdmin(page, async (route) => route.fulfill({ json: baseline }));
  await generate(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(
    page.getByRole("heading", { name: "Produção por médico" }),
  ).toBeVisible();
  const dimensions = await page.evaluate(() => ({
    documentWidth: document.documentElement.scrollWidth,
    viewportWidth: document.documentElement.clientWidth,
  }));
  expect(dimensions.documentWidth).toBeLessThanOrEqual(
    dimensions.viewportWidth + 1,
  );
  const axe = await new AxeBuilder({ page }).analyze();
  expect(axe.violations).toEqual([]);
});

test("valida período maior que um dia e rejeita intervalo invertido sem consultar API", async ({
  page,
}) => {
  let calls = 0;
  await signInAsAdmin(page, async (route) => {
    calls += 1;
    await route.fulfill({ json: baseline });
  });
  await generate(page, "2026-11-02", "2026-11-01");
  await expect(page.getByRole("alert")).toContainText(
    "A data final deve ser igual ou posterior à inicial",
  );
  expect(calls).toBe(0);
  await generate(page, "2025-01-01", "2026-11-01");
  await expect(page.getByRole("alert")).toContainText(
    "não pode ultrapassar 367 dias",
  );
  expect(calls).toBe(0);
});

test("mostra estado vazio com zeros retornados pelo serviço", async ({
  page,
}) => {
  await signInAsAdmin(page, async (route) =>
    route.fulfill({
      json: {
        ...baseline,
        summary: {
          totalEntries: 0,
          waiting: 0,
          called: 0,
          inProgress: 0,
          completed: 0,
          cancelled: 0,
          averageWaitSeconds: null,
          measuredWaits: 0,
        },
        bySeverity: [],
        doctors: [],
      },
    }),
  );
  await generate(page);
  await expect(page.getByRole("status")).toContainText(
    "Não existem entradas nem finalizações registradas",
  );
  await expect(page.locator(".operational-kpi strong")).toHaveText([
    "0",
    "0",
    "0",
  ]);
  await expect(
    page.getByText("Sem amostras válidas", { exact: true }),
  ).toBeVisible();
});

test("mostra erro de conexão e permite tentar novamente", async ({ page }) => {
  let calls = 0;
  await signInAsAdmin(page, async (route) => {
    calls += 1;
    if (calls === 1)
      return route.fulfill({
        status: 503,
        json: {
          error: { code: "SERVICE_UNAVAILABLE", message: "Unavailable" },
        },
      });
    await route.fulfill({ json: baseline });
  });
  await generate(page);
  await expect(
    page.getByRole("heading", { name: "Não foi possível gerar o relatório" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Tentar novamente" }).click();
  await expect(
    page.getByRole("heading", { name: "Visão geral" }),
  ).toBeVisible();
  expect(calls).toBe(2);
});

test("uma resposta atrasada não substitui o período da consulta mais recente", async ({
  page,
}) => {
  const pending: import("@playwright/test").Route[] = [];
  await signInAsAdmin(page, async (route) => {
    pending.push(route);
  });

  await generate(page, "2026-11-01", "2026-11-01");
  await expect.poll(() => pending.length).toBe(1);
  await page.getByLabel("Data inicial").fill("2026-11-02");
  await page.getByLabel("Data final").fill("2026-11-02");
  await page.locator("form.local-fields").evaluate((form) => {
    (form as HTMLFormElement).requestSubmit();
  });
  await expect.poll(() => pending.length).toBe(2);

  await pending[1].fulfill({
    json: {
      ...baseline,
      period: {
        ...baseline.period,
        dateFrom: "2026-11-02",
        dateTo: "2026-11-02",
      },
      summary: { ...baseline.summary, totalEntries: 2 },
    },
  });
  await expect(
    page.getByText("Período consultado: 02/11/2026 a 02/11/2026"),
  ).toBeVisible();
  await expect(page.locator(".operational-kpi strong").first()).toHaveText("2");

  await pending[0]
    .fulfill({
      json: {
        ...baseline,
        period: {
          ...baseline.period,
          dateFrom: "2026-11-01",
          dateTo: "2026-11-01",
        },
        summary: { ...baseline.summary, totalEntries: 99 },
      },
    })
    .catch(() => undefined);
  await expect(
    page.getByText("Período consultado: 02/11/2026 a 02/11/2026"),
  ).toBeVisible();
  await expect(page.locator(".operational-kpi strong").first()).toHaveText("2");
});

test("erros de autorização e sessão expirada usam mensagens específicas", async ({
  page,
}) => {
  let status = 403;
  await signInAsAdmin(page, async (route) =>
    route.fulfill({
      status,
      json: {
        error: {
          code: status === 403 ? "FORBIDDEN" : "UNAUTHENTICATED",
          message: "Denied",
        },
      },
    }),
  );
  await generate(page);
  await expect(page.getByRole("alert")).toContainText("não tem permissão");
  status = 401;
  await page.getByRole("button", { name: "Tentar novamente" }).click();
  await expect(page).toHaveURL(/\/login$/);
});

import { expect, test, type Page } from "@playwright/test";
import { captureScreen, trackPageErrors } from "./capture";
import {
  installApiFixtures,
  visualAccount,
  entryId,
  patientId,
  type VisualRole,
  type VisualEmailState,
  type VisualReportsState,
} from "./fixtures";

// Live-mode routes and meaningful screen states. No real patient, credentials,
// production API or backend database are ever accessed.
type Screen = {
  id: string;
  path: string;
  role?: VisualRole;
  state?:
    | "details"
    | "search-patient"
    | "select-patient"
    | "called"
    | "attending"
    | "prescribing"
    | "review"
    | "completed"
    | "new-employee"
    | "email-confirmation"
    | "email-no-email"
    | "email-unavailable"
    | "email-queued"
    | "email-processing"
    | "email-accepted"
    | "email-failed"
    | "reports-data"
    | "reports-empty"
    | "reports-loading"
    | "reports-error";
};

const screens: Screen[] = [
  { id: "login", path: "/login" },
  { id: "recuperar-senha", path: "/recuperar-senha" },
  { id: "transmissao-api", path: "/transmissao" },
  { id: "tv-publica-api", path: "/transmissao/tv" },
  { id: "pagina-nao-encontrada", path: "/pagina-inexistente" },
  { id: "recepcao-fila", path: "/recepcao", role: "RECEPCIONISTA" },
  {
    id: "recepcao-entradas",
    path: "/recepcao/entradas",
    role: "RECEPCIONISTA",
  },
  {
    id: "recepcao-detalhes",
    path: "/recepcao",
    role: "RECEPCIONISTA",
    state: "details",
  },
  {
    id: "recepcao-usuarios-restrito",
    path: "/recepcao/usuarios",
    role: "RECEPCIONISTA",
  },
  { id: "pacientes-lista", path: "/pacientes", role: "RECEPCIONISTA" },
  {
    id: "pacientes-busca",
    path: "/pacientes",
    role: "RECEPCIONISTA",
    state: "search-patient",
  },
  {
    id: "novo-cadastro-formulario",
    path: "/novo-cadastro",
    role: "RECEPCIONISTA",
  },
  {
    id: "novo-cadastro-entrada",
    path: "/novo-cadastro?patient=" + patientId,
    role: "RECEPCIONISTA",
    state: "select-patient",
  },
  { id: "medico-dashboard", path: "/medico", role: "MEDICO" },
  { id: "medico-fila", path: "/medico/fila", role: "MEDICO" },
  { id: "medico-historico", path: "/medico/historico", role: "MEDICO" },
  {
    id: "medico-detalhes-paciente",
    path: "/medico/fila/" + entryId,
    role: "MEDICO",
  },
  {
    id: "medico-paciente-chamado",
    path: "/medico",
    role: "MEDICO",
    state: "called",
  },
  {
    id: "medico-atendimento",
    path: "/medico",
    role: "MEDICO",
    state: "attending",
  },
  {
    id: "medico-prescricao",
    path: "/medico",
    role: "MEDICO",
    state: "prescribing",
  },
  {
    id: "medico-revisao-finalizacao",
    path: "/medico",
    role: "MEDICO",
    state: "review",
  },
  {
    id: "medico-atendimento-concluido",
    path: "/medico",
    role: "MEDICO",
    state: "completed",
  },
  { id: "admin-funcionarios", path: "/admin", role: "ADMIN" },
  {
    id: "admin-novo-funcionario",
    path: "/admin/novo-funcionario",
    role: "ADMIN",
  },
  { id: "admin-usuarios", path: "/admin/usuarios", role: "ADMIN" },
  { id: "admin-medicos", path: "/admin/medicos", role: "ADMIN" },
  { id: "admin-salas", path: "/admin/salas", role: "ADMIN" },
  { id: "admin-plantoes", path: "/admin/plantoes", role: "ADMIN" },
  { id: "admin-fila-indisponivel", path: "/admin/fila", role: "ADMIN" },
  { id: "admin-relatorios", path: "/admin/relatorios", role: "ADMIN" },
  { id: "relatorios-dados", path: "/admin/relatorios", role: "ADMIN", state: "reports-data" },
  { id: "relatorios-vazio", path: "/admin/relatorios", role: "ADMIN", state: "reports-empty" },
  { id: "relatorios-carregando", path: "/admin/relatorios", role: "ADMIN", state: "reports-loading" },
  { id: "relatorios-erro", path: "/admin/relatorios", role: "ADMIN", state: "reports-error" },
  { id: "prescricao-email-confirmacao", path: "/medico", role: "MEDICO", state: "email-confirmation" },
  { id: "prescricao-email-sem-email", path: "/medico", role: "MEDICO", state: "email-no-email" },
  { id: "prescricao-email-indisponivel", path: "/medico", role: "MEDICO", state: "email-unavailable" },
  { id: "prescricao-email-na-fila", path: "/medico", role: "MEDICO", state: "email-queued" },
  { id: "prescricao-email-processando", path: "/medico", role: "MEDICO", state: "email-processing" },
  { id: "prescricao-email-aceito", path: "/medico", role: "MEDICO", state: "email-accepted" },
  { id: "prescricao-email-falhou", path: "/medico", role: "MEDICO", state: "email-failed" },
];

const startByRole: Record<VisualRole, string> = {
  RECEPCIONISTA: "/recepcao",
  MEDICO: "/medico",
  ADMIN: "/admin",
};

async function enterAs(page: Page, role: VisualRole) {
  await page.goto("/login");
  await page.getByLabel("E-mail", { exact: true }).fill(visualAccount.email);
  await page.getByLabel("Senha", { exact: true }).fill(visualAccount.password);
  await page.getByRole("button", { name: "Entrar no sistema" }).click();
  await expect(page).toHaveURL(startByRole[role]);
}

// Use client-side navigation to preserve the deliberately memory-only JWT.
async function navigateTo(page: Page, route: string) {
  if (new URL(page.url()).pathname + new URL(page.url()).search === route)
    return;
  await page.evaluate((path) => {
    window.history.pushState({}, "", path);
    window.dispatchEvent(new PopStateEvent("popstate"));
  }, route);
  await expect(page).toHaveURL(route);
}

async function prepareState(page: Page, screen: Screen) {
  switch (screen.state) {
    case "reports-data":
    case "reports-empty":
    case "reports-loading":
    case "reports-error":
      await page.getByRole("button", { name: "Gerar relatório" }).click();
      if (screen.state === "reports-empty")
        await expect(page.getByRole("status")).toContainText("Não existem entradas nem finalizações");
      else if (screen.state === "reports-loading")
        await expect(page.getByRole("status")).toContainText("Consultando os indicadores");
      else if (screen.state === "reports-error")
        await expect(page.getByRole("heading", { name: "Não foi possível gerar o relatório" })).toBeVisible();
      else
        await expect(page.getByRole("heading", { name: "Visão geral" })).toBeVisible();
      break;
    case "details":
      await page.getByRole("link", { name: "Ver detalhes" }).first().click();
      await expect(page).toHaveURL("/recepcao/entradas/" + entryId);
      await expect(
        page.getByRole("region", { name: "Detalhes do atendimento" }),
      ).toContainText("Paciente de Demonstração");
      break;
    case "search-patient":
      await page.getByLabel("Buscar paciente por nome ou CPF").fill("Paciente");
      await page.getByRole("button", { name: "Buscar", exact: true }).click();
      await expect(
        page.getByRole("link", { name: /Paciente de Demonstração/ }),
      ).toBeVisible();
      break;
    case "select-patient":
      await expect(page.getByLabel("Médico de plantão")).toBeVisible();
      await page
        .getByLabel("Classificação informada pela recepção")
        .selectOption("AMARELO");
      await page
        .getByLabel("Médico de plantão")
        .selectOption("66666666-6666-4666-8666-666666666666");
      await page
        .getByLabel("Sintomas / queixa relatada")
        .fill("Dor de cabeça e tontura. Dados fictícios.");
      break;
    case "called":
    case "attending":
    case "prescribing":
    case "review":
    case "completed":
    case "email-confirmation":
    case "email-no-email":
    case "email-unavailable":
    case "email-queued":
    case "email-processing":
    case "email-accepted":
    case "email-failed":
      await page
        .getByRole("button", { name: "Chamar próximo paciente" })
        .click();
      await expect(page).toHaveURL("/medico/atendimento");
      await expect(
        page.getByRole("status").getByText("Paciente chamado"),
      ).toBeVisible();
      if (screen.state === "called") break;
      await page.getByRole("button", { name: /Iniciar atendimento/ }).click();
      await expect(
        page.getByRole("button", { name: /Prescrever e finalizar/ }),
      ).toBeVisible();
      if (screen.state === "attending") break;
      await page
        .getByRole("button", { name: /Prescrever e finalizar/ })
        .click();
      await expect(
        page.getByRole("heading", { name: "Prescrição e finalização" }),
      ).toBeVisible();
      await page
        .getByLabel("Descrição / conduta clínica")
        .fill("Registro de conduta com dados fictícios.");
      await page.getByRole("button", { name: "Adicionar medicamento" }).click();
      await page.getByLabel(/^Nome/).fill("Medicamento demonstrativo");
      await page.getByLabel("Dosagem").fill("1 unidade");
      await page
        .getByLabel("Instruções")
        .fill("Orientações fictícias para teste de interface.");
      await expect(
        page.getByRole("button", { name: "Revisar antes de finalizar" }),
      ).toBeEnabled();
      if (screen.state === "prescribing") break;
      await page
        .getByRole("button", { name: "Revisar antes de finalizar" })
        .click();
      await expect(page.getByText("Revisar antes de finalizar")).toBeVisible();
      if (screen.state === "review") break;
      await page.getByRole("button", { name: "Confirmar finalização" }).click();
      await expect(
        page.getByRole("heading", {
          name: "Prescrição registrada",
          exact: true,
        }),
      ).toBeVisible();
      await expect(page.locator(".av-toast-stack .av-toast")).toHaveCount(0);
      if (screen.state === "email-confirmation") {
        const send = page.getByRole("button", { name: "Enviar prescrição por e-mail" });
        await expect(send).toBeEnabled();
        await send.click();
        await expect(page.getByRole("dialog", { name: "Confirmar envio da prescrição" })).toBeVisible();
      } else if (screen.state?.startsWith("email-")) {
        const stateText: Record<string, string> = {
          "email-no-email": "paciente sem e-mail cadastrado ou prescrição não elegível",
          "email-unavailable": "O envio pelo Gmail não está habilitado no servidor.",
          "email-queued": "Solicitação registrada, aguardando processamento",
          "email-processing": "Preparando e enviando a prescrição",
          "email-accepted": "E-mail aceito pelo Gmail; recebimento não confirmado",
          "email-failed": "O envio apresentou uma falha",
        };
        if (screen.state === "email-no-email") {
          await expect(page.getByText(stateText[screen.state])).toBeVisible();
        } else {
          await expect(page.locator("#prescription-email-help")).toContainText(
            stateText[screen.state],
          );
        }
      }
      break;
    default:
      break;
  }
}

for (const screen of screens) {
  test("API simulada / " + screen.id, async ({ page }, info) => {
    const errors = trackPageErrors(page);
    await page.clock.setFixedTime(new Date("2026-10-19T15:30:00-03:00"));
    const fixtures = await installApiFixtures(
      page,
      screen.role || "RECEPCIONISTA",
      {
        emailState: screen.state === "email-confirmation"
          ? "eligible"
          : screen.state?.startsWith("email-")
            ? screen.state.slice("email-".length) as VisualEmailState
            : undefined,
        reportsState: screen.state?.startsWith("reports-")
          ? screen.state.slice("reports-".length) as VisualReportsState
          : undefined,
      },
    );
    if (screen.role) {
      await enterAs(page, screen.role);
      await navigateTo(page, screen.path);
    } else {
      await page.goto(screen.path);
    }
    await expect(page.locator("h1:visible, h2:visible").first()).toBeVisible();
    await prepareState(page, screen);
    await page
      .getByRole("button", { name: "Fechar notificação" })
      .evaluateAll((buttons) =>
        buttons.forEach((button) => (button as HTMLButtonElement).click()),
      );
    if (screen.id === "admin-medicos")
      await expect(page.locator(".clinic-record").first()).toContainText(
        "Dra. Helena Exemplo",
      );
    if (screen.id === "admin-salas")
      await expect(page.locator(".clinic-record").first()).toContainText(
        "Consultório 02",
      );
    if (screen.id === "admin-plantoes")
      await expect(page.locator(".clinic-slot").first()).toContainText(
        "Consultório 02",
      );
    await captureScreen(page, info, "api", screen.id, errors);
    expect(
      fixtures.unexpected,
      "Todas as chamadas da API devem estar simuladas",
    ).toEqual([]);
  });
}

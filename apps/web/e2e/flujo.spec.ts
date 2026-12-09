import { expect, test, type Page } from "@playwright/test";

const SHOTS = process.env.SHOTS_DIR;
const shot = async (page: Page, name: string) => {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true });
};

const nav = (page: Page, name: string) => page.getByRole("navigation").getByRole("link", { name, exact: true }).click();

async function login(page: Page, email: string) {
  await page.goto("/login");
  await page.getByLabel("Correo").fill(email);
  await page.getByLabel("Contraseña").fill("demo-mvz-2026");
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.getByRole("link", { name: "Tablero" })).toBeVisible();
}

test("recepción → triage → consulta → hospitalización → alta → seguimiento", async ({ page }) => {
  const name = `Luna${Date.now() % 100000}`;
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  // Recepción registra la llegada y hace triage.
  await login(page, "recepcion@demo.mvz");
  await shot(page, "01-tablero");
  await nav(page, "Recepción");
  await expect(page.getByText("Kira").locator("visible=true")).toBeVisible();
  await shot(page, "02-recepcion");
  await page.getByRole("button", { name: "+ Registrar llegada" }).click();
  await page.getByRole("button", { name: "Paciente nuevo" }).click();
  await page.getByLabel("Nombre completo").fill("Tutora de Prueba");
  await page.getByLabel("Teléfono", { exact: true }).fill("5551234567");
  await page.getByLabel("El tutor leyó y acepta el aviso de privacidad.").check();
  await page.getByLabel("Nombre", { exact: true }).fill(name);
  await page.getByLabel("Raza").fill("Mestizo");
  await shot(page, "03-paciente-nuevo");
  await page.getByRole("button", { name: "Guardar y continuar" }).click();
  await page.getByLabel("¿Por qué viene hoy?").fill("Vómito desde ayer");
  await page.getByRole("button", { name: "Registrar llegada", exact: true }).click();
  await expect(page).toHaveURL(/\/visitas\//);
  const visitUrl = page.url();

  await page.getByRole("button", { name: "Hacer triage" }).click();
  await page.getByRole("button", { name: /Amarillo/ }).click();
  await page.getByLabel("Peso (kg)").fill("8");
  await page.getByLabel("FC (lpm)").fill("120");
  await page.getByLabel("T° (°C)").fill("39.2");
  await shot(page, "04-triage");
  await page.getByRole("button", { name: "Guardar triage" }).click();
  await expect(page.getByText("Esperando consulta").locator("visible=true")).toBeVisible();
  // Recepción no ve acciones médicas.
  await expect(page.getByRole("button", { name: "Hospitalizar" })).toHaveCount(0);
  await page.getByRole("button", { name: "Cerrar sesión" }).click();

  // La MVZ consulta y hospitaliza.
  await login(page, "mvz@demo.mvz");
  await page.goto(visitUrl);
  await page.getByRole("button", { name: "+ Nota de consulta" }).click();
  await page.getByLabel("S · Subjetivo").fill("Vómito x3, come poco.");
  await page.getByLabel("Dx presuntivo").fill("Gastroenteritis");
  await page.getByRole("button", { name: "Guardar nota" }).click();
  await expect(page.getByText("Dx presuntivo: Gastroenteritis").locator("visible=true")).toBeVisible();
  await shot(page, "05-visita");

  await page.getByRole("button", { name: "Hospitalizar" }).click();
  await page.getByLabel("Jaula").selectOption({ label: "J3 · Hospital general" });
  await expect(page.getByLabel("Peso (kg)")).toHaveValue("8");
  await page.getByRole("button", { name: "Hospitalizar y abrir orden" }).click();
  await expect(page).toHaveURL(/\/hospital\//);
  await expect(page.getByRole("heading", { name: new RegExp(name) })).toBeVisible();

  // Indicación de medicamento: muestra mg/kg antes de guardar.
  await page.getByRole("button", { name: "+ Nueva indicación" }).click();
  await page.getByLabel("Nombre", { exact: true }).fill("Maropitant");
  await page.getByLabel("Dosis", { exact: true }).fill("0.8");
  await expect(page.getByLabel("Concentración (mg/ml)")).toHaveValue("10");
  await expect(page.getByText("1 mg/kg").locator("visible=true")).toBeVisible();
  await page.getByLabel("Frecuencia").selectOption("SID");
  await page.getByLabel("Primera aplicación").selectOption({ index: 0 });
  await shot(page, "06-nueva-indicacion");
  await page.getByRole("button", { name: "Agregar a la orden" }).click();
  await expect(page.getByRole("rowheader", { name: /Maropitant/ })).toBeVisible();

  // Monitoreo de FC.
  await page.getByRole("button", { name: "+ Nueva indicación" }).click();
  await page.getByLabel("Tipo").selectOption("monitoreo");
  await page.getByLabel("Frecuencia").selectOption("c/4h");
  await page.getByLabel("Primera aplicación").selectOption({ index: 0 });
  await page.getByRole("button", { name: "Agregar a la orden" }).click();
  await expect(page.getByRole("rowheader", { name: /^FC/ })).toBeVisible();

  // Aplicar el medicamento y capturar la FC.
  await page.getByRole("button", { name: /^Maropitant, .*pendiente/ }).first().click();
  await page.getByRole("button", { name: "Marcar aplicada" }).click();
  await expect(page.getByRole("button", { name: /^Maropitant, .*aplicada/ })).toContainText("LM");
  await page.getByRole("button", { name: /^FC, .*pendiente/ }).first().click();
  await page.getByRole("button", { name: "Guardar valor" }).isDisabled();
  await page.getByLabel("FC (lpm)").fill("118");
  await page.getByRole("button", { name: "Guardar valor" }).click();
  await expect(page.getByRole("button", { name: /^FC, .*aplicada/ })).toContainText("118");

  // Material.
  await page.getByRole("button", { name: "Agregar Catéter" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: "Catéter" })).toContainText("1");
  await shot(page, "07-orden-terapeutica");

  // Hoja de demostración con el día completo y pizarrón.
  await page.getByRole("link", { name: "← Pizarrón" }).click();
  await expect(page.getByText("Mía").locator("visible=true")).toBeVisible();
  await expect(page.getByText(name).locator("visible=true")).toBeVisible();
  await shot(page, "08-pizarron");
  await page.getByText("Mía").locator("visible=true").first().click();
  await expect(page.getByRole("rowheader", { name: /Buprenorfina/ })).toBeVisible();
  await shot(page, "09-orden-mia");

  // Alta con seguimiento.
  await page.goto(visitUrl);
  await page.getByRole("button", { name: "Dar de alta" }).click();
  await page.getByLabel("Resumen de la atención").fill("Sin vómito en 12 h, come bien.");
  await page.getByLabel("Indicaciones para casa").fill("Dieta blanda 3 días.");
  await page.getByLabel("Llamada de seguimiento").fill("2026-11-18");
  await page.getByRole("button", { name: "Confirmar egreso" }).click();
  await expect(page.getByRole("heading", { name: /Alta · Alta médica/ })).toBeVisible();
  await shot(page, "10-alta");

  await nav(page, "Seguimiento");
  await expect(page.getByRole("link", { name })).toBeVisible();
  await shot(page, "11-seguimiento");

  await nav(page, "Hospitalización");
  await expect(page.getByText("Mía").locator("visible=true")).toBeVisible();
  await expect(page.getByText(name).locator("visible=true")).toHaveCount(0);

  await nav(page, "Reportes");
  await expect(page.getByRole("heading", { name: "Material consumido" })).toBeVisible();
  await shot(page, "12-reportes");

  expect(errors).toEqual([]);
});

test("administración: personal, catálogos y auditoría", async ({ page }) => {
  await login(page, "admin@demo.mvz");
  await nav(page, "Personal");
  await expect(page.getByRole("cell", { name: /MVZ Laura Méndez/ })).toBeVisible();
  await shot(page, "13-personal");
  await nav(page, "Catálogos");
  await expect(page.getByRole("cell", { name: "Maropitant" })).toBeVisible();
  await nav(page, "Auditoría");
  await expect(page.getByRole("cell", { name: "Aplicaciones" }).first()).toBeVisible();
  await expect(page.getByText("Inició sesión").first()).toBeVisible();
  await shot(page, "14-auditoria");
  await page.getByLabel("Filtrar por tipo de registro").selectOption("accesos");
  await expect(page.getByRole("cell", { name: "Acceso", exact: true }).first()).toBeVisible();
  await expect(page.getByRole("cell", { name: "Aplicaciones" })).toHaveCount(0);
  await shot(page, "15-accesos");
});

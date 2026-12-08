import { expect, test, type Page } from "@playwright/test";

const SHOTS = process.env.SHOTS_DIR;
const shot = async (page: Page, name: string) => {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/tablet-${name}.png` });
};
const btn = (page: Page, name: string | RegExp) => page.getByRole("button", { name }).locator("visible=true");

async function pin(page: Page, who: string, digits: string) {
  // El diálogo recuerda a la última persona que firmó; si es otra, se cambia.
  const keypad = page.getByRole("button", { name: "Dígito 1", exact: true });
  const person = page.getByRole("button", { name: who, exact: true });
  await expect(keypad.or(person).first()).toBeVisible();
  if (await keypad.isVisible()) {
    if (!(await page.getByText(who, { exact: true }).locator("visible=true").count())) await page.getByRole("button", { name: "Cambiar de persona" }).click();
  }
  if (await person.isVisible().catch(() => false)) await person.click();
  for (const d of digits) await page.getByRole("button", { name: `Dígito ${d}`, exact: true }).click();
}

test("tablet: pizarrón, orden terapéutica con PIN, tareas y llegada", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  await page.goto("/");
  await page.getByLabel("Correo de la tablet").fill("tablet@demo.mvz");
  await page.getByLabel("Contraseña").fill("demo-mvz-2026");
  await btn(page, "Entrar").click();

  // Pizarrón.
  await expect(btn(page, /^Mía, J1/)).toBeVisible({ timeout: 20_000 });
  await expect(btn(page, /^Simón, J2/)).toBeVisible();
  await shot(page, "01-pizarron");

  // Orden terapéutica de Mía.
  await btn(page, /^Mía, J1/).click();
  await expect(btn(page, "Buprenorfina, opciones")).toBeVisible();
  await shot(page, "02-hoja");

  // PIN incorrecto: no registra y lo dice.
  const cell = btn(page, /^Solución Hartmann, .*(pendiente|atrasada)/).first();
  const label = await cell.getAttribute("aria-label");
  const time = label!.match(/, (\d\d:\d\d):/)![1]!;
  await cell.click();
  await btn(page, "Marcar aplicada").click();
  await shot(page, "03-quien");
  await pin(page, "Mariana Soto", "0000");
  await expect(page.getByText("PIN incorrecto.")).toBeVisible();
  await shot(page, "04-pin");
  // PIN correcto: queda firmada con sus iniciales.
  await pin(page, "Mariana Soto", "3333");
  await expect(btn(page, new RegExp(`^Solución Hartmann, ${time}: aplicada`))).toContainText("MS");

  // Un técnico no puede indicar tratamientos.
  await btn(page, "+ Indicación").click();
  await page.getByLabel("Nombre", { exact: true }).fill("Melox");
  await btn(page, "Meloxicam").click();
  await page.getByLabel("Dosis", { exact: true }).fill("0.1");
  await expect(page.getByText("0.161 mg/kg")).toBeVisible();
  await shot(page, "05-indicacion");
  await btn(page, "Firmar y agregar (PIN de MVZ)").click();
  await expect(btn(page, "Mariana Soto")).toHaveCount(0);
  await pin(page, "MVZ Laura Méndez", "1111");
  await expect(btn(page, "Meloxicam, opciones")).toBeVisible();

  // Una dosis futura no se puede palomear por adelantado.
  const later = btn(page, /^Omeprazol, .*pendiente/).last();
  await later.click();
  await btn(page, "Marcar aplicada").click();
  await pin(page, "Mariana Soto", "3333");
  await expect(page.getByText(/Falta más de una hora/)).toBeVisible();
  await btn(page, "Cancelar").click();
  await btn(page, "Cerrar").click();

  // Medición extra de glicemia fuera de horario.
  await btn(page, "Glicemia, opciones").click();
  await btn(page, "+ Medición extra").click();
  await page.getByLabel("Glicemia (mg/dL)").fill("98");
  await btn(page, "Guardar valor").click();
  await pin(page, "Mariana Soto", "3333");
  await expect(btn(page, /^Glicemia, .*: aplicada/).filter({ hasText: "98" })).toBeVisible();

  // Material.
  await btn(page, "Agregar Agujas").click();
  await shot(page, "06-hoja-despues");

  // Tareas.
  await btn(page, "← Volver").click();
  await page.getByRole("tab", { name: "Tareas" }).click();
  await expect(page.getByText(/Ahora y atrasadas/).locator("visible=true")).toBeVisible();
  await shot(page, "07-tareas");

  // Llegada de un paciente nuevo, con firma del aviso de privacidad.
  const name = `Nube${Date.now() % 100000}`;
  await page.getByRole("tab", { name: "Recepción" }).click();
  await expect(btn(page, /^Kira/)).toBeVisible();
  await shot(page, "08-recepcion");
  await btn(page, "+ Registrar llegada").click();
  await btn(page, "Paciente nuevo").click();
  await page.getByLabel("Nombre completo").fill("Tutor Tablet");
  await page.getByLabel("Teléfono", { exact: true }).fill("5559876543");
  await page.getByLabel("Nombre", { exact: true }).fill(name);
  await page.getByRole("radio", { name: "Felino" }).click();
  await shot(page, "09-paciente-nuevo");
  await btn(page, "Guardar y continuar").click();

  const pad = page.getByLabel("Recuadro de firma");
  await expect(pad).toBeVisible();
  await expect(btn(page, "Acepto y firmo")).toBeDisabled();
  const box = (await pad.boundingBox())!;
  await page.mouse.move(box.x + 60, box.y + 120);
  await page.mouse.down();
  for (let i = 1; i <= 12; i++) await page.mouse.move(box.x + 60 + i * 30, box.y + 120 + Math.sin(i) * 50);
  await page.mouse.up();
  await shot(page, "10-firma");
  await btn(page, "Acepto y firmo").click();

  await btn(page, "Agregar: Vómito").click();
  await btn(page, "Registrar llegada").click();
  await pin(page, "Paola Ruiz", "5555");
  await expect(btn(page, "Hacer triage")).toBeVisible();

  await btn(page, "Hacer triage").click();
  await page.getByRole("radio", { name: /Naranja/ }).click();
  await page.getByLabel("Peso (kg)").fill("4,2");
  await page.getByLabel("FC (lpm)").fill("190");
  await shot(page, "11-triage");
  await btn(page, "Guardar triage").click();
  await pin(page, "Paola Ruiz", "5555");
  await expect(page.getByText("4.2 kg").locator("visible=true")).toBeVisible();
  await shot(page, "12-visita");

  expect(errors).toEqual([]);
});

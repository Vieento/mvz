import { describe, expect, it } from "vitest";
import {
  GRID_SLOTS, checkRange, clinicalDayOf, clinicalDayRange, compareQueue, fromLocal, generateSchedule,
  localParts, mgPerKg, mlForDose, mlKgDay, nextSlotStart, slotIndexOf, taskUrgency, worstUrgency,
} from "./index";

const at = (d: number, h: number, m = 0) => fromLocal(2026, 11, d, h, m);
const hours = (list: Date[]) => list.map((d) => localParts(d).hour);

describe("día clínico", () => {
  it("la cuadrícula coincide con la hoja de papel", () => {
    expect(GRID_SLOTS).toEqual([8, 10, 12, 14, 16, 18, 20, 22, 0, 2, 4, 6]);
  });
  it("la madrugada pertenece al día anterior", () => {
    expect(clinicalDayOf(at(15, 3))).toBe("2026-11-14");
    expect(clinicalDayOf(at(15, 8))).toBe("2026-11-15");
    expect(clinicalDayOf(at(15, 7, 59))).toBe("2026-11-14");
  });
  it("el rango va de 08:00 a 08:00", () => {
    const { start, end } = clinicalDayRange("2026-11-14");
    expect(start).toEqual(at(14, 8));
    expect(end).toEqual(at(15, 8));
  });
  it("ubica la columna", () => {
    expect(slotIndexOf(at(14, 8))).toBe(0);
    expect(slotIndexOf(at(14, 9, 59))).toBe(0);
    expect(slotIndexOf(at(15, 0))).toBe(8);
    expect(slotIndexOf(at(15, 7))).toBe(11);
  });
  it("redondea a la siguiente columna", () => {
    expect(nextSlotStart(at(14, 9, 10))).toEqual(at(14, 10));
    expect(nextSlotStart(at(14, 10))).toEqual(at(14, 10));
    expect(nextSlotStart(at(14, 23, 30))).toEqual(at(15, 0));
  });
});

describe("horarios", () => {
  const day = clinicalDayRange("2026-11-14");
  it("SID, BID, TID, QID", () => {
    expect(hours(generateSchedule("SID", at(14, 10), day.start, day.end))).toEqual([10]);
    expect(hours(generateSchedule("BID", at(14, 10), day.start, day.end))).toEqual([10, 22]);
    expect(hours(generateSchedule("TID", at(14, 8), day.start, day.end))).toEqual([8, 16, 0]);
    expect(hours(generateSchedule("QID", at(14, 8), day.start, day.end))).toEqual([8, 14, 20, 2]);
  });
  it("no se desfasa al pedir el día siguiente", () => {
    const next = clinicalDayRange("2026-11-15");
    expect(hours(generateSchedule("TID", at(14, 12), next.start, next.end))).toEqual([12, 20, 4]);
  });
  it("no genera antes de la primera dosis ni después del fin", () => {
    expect(hours(generateSchedule("c/4h", at(14, 18), day.start, day.end))).toEqual([18, 22, 2, 6]);
    expect(hours(generateSchedule("c/4h", at(14, 8), day.start, day.end, at(14, 17)))).toEqual([8, 12, 16]);
  });
  it("dosis única y PRN", () => {
    expect(generateSchedule("dosis_unica", at(14, 11), day.start, day.end)).toEqual([at(14, 11)]);
    expect(generateSchedule("dosis_unica", at(13, 11), day.start, day.end)).toEqual([]);
    expect(generateSchedule("PRN", at(14, 11), day.start, day.end)).toEqual([]);
  });
  it("infusión continua se revisa en cada columna", () => {
    expect(generateSchedule("continua", at(14, 8), day.start, day.end)).toHaveLength(12);
  });
});

describe("urgencia de tareas", () => {
  const now = at(14, 12);
  it("clasifica por tiempo", () => {
    expect(taskUrgency("aplicada", at(14, 8), now)).toBe("hecha");
    expect(taskUrgency("pendiente", at(14, 11), now)).toBe("atrasada");
    expect(taskUrgency("pendiente", at(14, 11, 45), now)).toBe("ahora");
    expect(taskUrgency("pendiente", at(14, 12, 30), now)).toBe("ahora");
    expect(taskUrgency("pendiente", at(14, 14), now)).toBe("proxima");
    expect(taskUrgency("pendiente", at(14, 20), now)).toBe("futura");
  });
  it("el paciente toma su peor estado", () => {
    expect(worstUrgency(["futura", "atrasada", "hecha"])).toBe("atrasada");
    expect(worstUrgency([])).toBe("hecha");
  });
});

describe("dosis", () => {
  it("calcula mg/kg", () => {
    expect(mgPerKg({ dose: 0.5, unit: "ml", concentrationMgMl: 50, weightKg: 5 })).toBe(5);
    expect(mgPerKg({ dose: 20, unit: "mg", weightKg: 8 })).toBe(2.5);
  });
  it("no inventa cuando faltan datos", () => {
    expect(mgPerKg({ dose: 0.5, unit: "ml", weightKg: 5 })).toBeNull();
    expect(mgPerKg({ dose: 0.5, unit: "ml", concentrationMgMl: 50 })).toBeNull();
    expect(mgPerKg({ dose: 1, unit: "tab", concentrationMgMl: 50, weightKg: 5 })).toBeNull();
  });
  it("volumen y fluidos", () => {
    expect(mlForDose(5, 5, 50)).toBe(0.5);
    expect(mlKgDay(15, 6)).toBe(60);
  });
  it("rango del catálogo", () => {
    expect(checkRange(5, 2, 4)).toBe("alta");
    expect(checkRange(1, 2, 4)).toBe("baja");
    expect(checkRange(3, 2, 4)).toBe("en_rango");
    expect(checkRange(3)).toBe("sin_rango");
    expect(checkRange(null, 2, 4)).toBe("sin_rango");
  });
});

describe("cola de triage", () => {
  it("ordena por urgencia y luego por llegada", () => {
    const q = [
      { id: "verde", level: "verde" as const, arrivedAt: at(14, 9) },
      { id: "sin", level: null, arrivedAt: at(14, 9, 30) },
      { id: "rojo", level: "rojo" as const, arrivedAt: at(14, 10) },
      { id: "am2", level: "amarillo" as const, arrivedAt: at(14, 9, 50) },
      { id: "am1", level: "amarillo" as const, arrivedAt: at(14, 9, 40) },
    ];
    expect(q.sort(compareQueue).map((x) => x.id)).toEqual(["rojo", "am1", "am2", "sin", "verde"]);
  });
});

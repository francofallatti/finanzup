// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import StatsApp from "./StatsApp.jsx";

// The dollar of the net worth: the same every time, without asking for it.
vi.mock("./services/dolarApi.js", () => ({
  fetchDollarRates: async () => ({
    ccl: 1200,
    card: 1500,
    official: 1000,
    mep: 1150,
    blue: 1250,
    updatedAt: new Date("2026-12-10T12:00:00"),
  }),
  fetchDollarHistory: async () => new Map(),
}));

// The screen shows the month of today: the tests stand on a fixed day.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-10T12:00:00"));
  // Recharts measures its box; jsdom has nothing to measure, and draws no chart.
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  localStorage.clear();
});

const categories = [
  {
    id: "k1",
    name: "Comida",
    color: "#4ade80",
    icon: "utensils",
    kind: "expense",
  },
  {
    id: "k2",
    name: "Panadería",
    color: "#4ade80",
    icon: "utensils",
    kind: "expense",
    parentId: "k1",
  },
  {
    id: "k3",
    name: "Transporte",
    color: "#38bdf8",
    icon: "car",
    kind: "expense",
  },
  {
    id: "k4",
    name: "Sueldo",
    color: "#34d399",
    icon: "briefcase",
    kind: "income",
  },
];
// A card without a closing day: each expense is paid in the month it was bought.
const cards = [{ id: "c1", name: "Visa", limit: 1000000, color: "#60a5fa" }];
const cardExpenses = [
  {
    id: "e1",
    cardId: "c1",
    date: "2026-12-02",
    description: "Asado",
    amount: 30000,
    installments: 1,
    categoryId: "k1",
  },
  {
    id: "e2",
    cardId: "c1",
    date: "2026-11-15",
    description: "Nafta",
    amount: 50000,
    installments: 1,
    categoryId: "k3",
  },
];
const movements = [
  {
    id: "m1",
    date: "2026-12-05",
    type: "expense",
    amount: 6000,
    description: "Pan",
    categoryId: "k2",
  },
  {
    id: "m2",
    date: "2026-11-05",
    type: "expense",
    amount: 24000,
    description: "Pan",
    categoryId: "k2",
  },
  {
    id: "m3",
    date: "2026-12-03",
    type: "expense",
    amount: 20000,
    description: "Colectivo",
    categoryId: "k3",
  },
  {
    id: "m4",
    date: "2026-12-01",
    type: "income",
    amount: 900000,
    description: "Sueldo",
    categoryId: "k4",
  },
  {
    id: "m5",
    date: "2026-11-01",
    type: "income",
    amount: 750000,
    description: "Sueldo",
    categoryId: "k4",
  },
];
const setup = (initial = {}) =>
  render(
    <StatsApp
      initial={{ categories, cards, cardExpenses, movements, ...initial }}
    />,
  );
const rowOf = (name) =>
  screen.getByText(name, { selector: ".categories__name" }).closest("li");
const spentOf = (name) => rowOf(name).querySelector(".categories__spent");

describe("StatsApp: the month of each category", () => {
  it("shows what each one took this month and how it moved against the one before", () => {
    setup();
    expect(screen.getByText("Montos de dic 26")).toBeTruthy();
    // Comida: 30.000 on the card and 6.000 in its subcategory, against 24.000.
    expect(spentOf("Comida").textContent).toMatch(/36\.000\+50%/);
    expect(spentOf("Comida").title).toMatch(/En nov 26: \$\s24\.000/);
    expect(spentOf("Transporte").textContent).toMatch(/20\.000−60%/);
    expect(spentOf("Sueldo").textContent).toMatch(/900\.000\+20%/);
  });

  it("colors a rise as bad news for an expense and good news for an income", () => {
    setup();
    expect(spentOf("Comida").querySelector(".down").textContent).toBe("+50%");
    expect(spentOf("Transporte").querySelector(".up").textContent).toBe("−60%");
    expect(spentOf("Sueldo").querySelector(".up").textContent).toBe("+20%");
  });

  it("adds up each list, and counts a subcategory on its own once unfolded", () => {
    setup();
    // 56.000 against 74.000 the month before, on top of the screen.
    expect(totalOf("Gastos").textContent).toMatch(
      /56\.000−24% vs\. el mes anterior/,
    );
    fireEvent.click(screen.getByRole("button", { name: /1 subcategoría/ }));
    expect(spentOf("Panadería").textContent).toMatch(/6\.000−75%/);
  });

  it("moves to another month, where what had nothing before is new", () => {
    setup();
    fireEvent.click(screen.getByRole("button", { name: "Mes anterior" }));
    expect(screen.getByText("Montos de nov 26")).toBeTruthy();
    expect(spentOf("Transporte").textContent).toMatch(/50\.000nuevo/);
    fireEvent.click(screen.getByRole("button", { name: "Mes anterior" }));
    // October: nothing then; Transporte shows nothing at all.
    expect(spentOf("Transporte")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Mes siguiente" }));
    fireEvent.click(screen.getByRole("button", { name: "Mes siguiente" }));
    fireEvent.click(screen.getByRole("button", { name: "Mes siguiente" }));
    // January: nothing yet, against December.
    expect(spentOf("Comida").textContent).toMatch(/\$\s0−100%/);
  });
});

// The card of one of the totals of the month, by its label.
const totalOf = (label) =>
  within(screen.getByRole("region", { name: "Totales del período" }))
    .getByText(label)
    .closest(".stats-totals__card");

describe("StatsApp: the totals of the month", () => {
  it("says what came in, what went out, where it came from and what was left", () => {
    setup();
    expect(totalOf("Ingresos").textContent).toMatch(
      /900\.000\+20% vs\. el mes anterior/,
    );
    expect(totalOf("Ingresos").querySelector(".up")).toBeTruthy();
    // The asado on the card; the bread and the bus in the manager.
    expect(totalOf("Gastos").textContent).toMatch(
      /Tarjetas \$\s30\.000 · Gestor \$\s26\.000/,
    );
    expect(totalOf("Gastos").querySelector(".up").textContent).toMatch(/−24%/);
    expect(totalOf("Ahorro").textContent).toMatch(
      /844\.000.*94% de lo que entró/,
    );
  });

  it("says so when more went out than came in", () => {
    setup({
      movements: movements.filter((movement) => movement.type === "expense"),
    });
    expect(
      totalOf("Gastaste de más").querySelector("strong.down").textContent,
    ).toMatch(/^\$\s56\.000$/);
    expect(totalOf("Gastaste de más").textContent).toMatch(
      /Salió más de lo que entró/,
    );
    expect(totalOf("Ingresos").textContent).not.toMatch(/vs\./);
  });

  it("gives each currency its sign when pesos and dollars go opposite ways", () => {
    const dollarsIn = {
      id: "m9",
      date: "2026-12-04",
      type: "income",
      amount: 100,
      description: "Freelance",
      categoryId: "k4",
      currency: "USD",
    };
    setup({
      movements: [
        ...movements.filter((movement) => movement.type === "expense"),
        dollarsIn,
      ],
    });
    expect(totalOf("Ahorro").querySelector("strong.down").textContent).toMatch(
      /^-\$\s56\.000 y \+US\$100\.00$/,
    );
  });
});

describe("StatsApp: comparing two months", () => {
  it("puts each amount next to the one of the other month, and lets that month be any", () => {
    setup();
    fireEvent.click(screen.getByRole("button", { name: /Comparar/ }));
    // Against the month before, side by side.
    expect(spentOf("Comida").textContent).toMatch(
      /^\$\s24\.000\$\s36\.000\+50%$/,
    );
    expect(totalOf("Ingresos").textContent).toMatch(
      /\+20% vs\. el mes anterior.*En nov 26: \$\s750\.000/,
    );
    expect(totalOf("Ahorro").textContent).toMatch(/En nov 26: \$\s676\.000/);
    // Against October, which had nothing.
    fireEvent.change(screen.getByLabelText("Período con el que se compara"), {
      target: { value: "2026-10" },
    });
    expect(spentOf("Comida").textContent).toMatch(/36\.000nuevo/);
    expect(totalOf("Ingresos").textContent).toMatch(/Nada en oct 26/);
    // The other month stays put while the arrows move this one.
    fireEvent.click(screen.getByRole("button", { name: "Mes anterior" }));
    expect(spentOf("Comida").title).toMatch(/En oct 26/);
    fireEvent.click(screen.getByRole("button", { name: /Comparar/ }));
    expect(spentOf("Comida").title).toMatch(/En oct 26/);
    expect(screen.queryByLabelText("Período con el que se compara")).toBeNull();
  });
});

describe("StatsApp: the filters", () => {
  const accounts = [
    { id: "a1", name: "Banco", color: "#34d399", currency: "ARS", balance: 0 },
  ];
  // The bus and the salary went through the bank; the bread, through no account.
  const withAccounts = movements.map((movement) =>
    ["m3", "m4"].includes(movement.id)
      ? { ...movement, accountId: "a1" }
      : movement,
  );
  const scopes = () => screen.getByRole("group", { name: "Qué contar" });

  it("counts only one card, or only what went through one account", () => {
    setup({ accounts, movements: withAccounts });
    expect(
      within(scopes())
        .getAllByRole("button")
        .map((button) => button.textContent),
    ).toEqual(["Todo", "Visa", "Banco"]);
    fireEvent.click(within(scopes()).getByRole("button", { name: "Visa" }));
    // Only the asado on the card.
    expect(totalOf("Gastos").textContent).toMatch(/\$\s30\.000/);
    expect(spentOf("Comida").textContent).toMatch(/30\.000/);
    expect(screen.getByText(/Solo las cuotas de esta tarjeta/)).toBeTruthy();
    // A card has only expenses: no incomes, no savings.
    expect(screen.queryByRole("heading", { name: "Ingresos" })).toBeNull();
    expect(
      within(
        screen.getByRole("region", { name: "Totales del período" }),
      ).queryByText("Ahorro"),
    ).toBeNull();
    fireEvent.click(within(scopes()).getByRole("button", { name: "Banco" }));
    expect(totalOf("Gastos").textContent).toMatch(/\$\s20\.000/);
    expect(totalOf("Ingresos").textContent).toMatch(/900\.000/);
    expect(spentOf("Comida")).toBeNull();
    fireEvent.click(within(scopes()).getByRole("button", { name: "Todo" }));
    expect(totalOf("Gastos").textContent).toMatch(/56\.000/);
  });

  it("hides the categories with nothing in the month, and remembers it", () => {
    setup({ accounts, movements: withAccounts });
    fireEvent.click(within(scopes()).getByRole("button", { name: "Banco" }));
    fireEvent.click(screen.getByLabelText("Ocultar las que están en 0"));
    expect(
      screen.queryByText("Comida", { selector: ".categories__name" }),
    ).toBeNull();
    expect(rowOf("Transporte")).toBeTruthy();
    expect(screen.getByText("1 sin nada este mes")).toBeTruthy();
    expect(localStorage.getItem("stats-hide-empty")).toBe("true");
  });
});

describe("StatsApp: only reads", () => {
  it("counts what each category has in the month on screen and offers nothing to change them", () => {
    setup();
    // December: the asado on the card and the bread of its subcategory.
    expect(rowOf("Comida").textContent).toMatch(/2 gastos/);
    expect(rowOf("Comida").querySelector(".categories__count").title).toBe(
      "1 en la categoría y 1 en sus subcategorías",
    );
    expect(rowOf("Sueldo").textContent).toMatch(/1 ingreso/);
    fireEvent.click(screen.getByRole("button", { name: "Mes anterior" }));
    expect(rowOf("Comida").textContent).toMatch(/1 gasto/);
    expect(rowOf("Transporte").textContent).toMatch(/1 gasto/);
    fireEvent.click(screen.getByRole("button", { name: "Mes anterior" }));
    // October had nothing: no count at all.
    expect(rowOf("Comida").querySelector(".categories__count")).toBeNull();
    expect(
      screen.queryByRole("button", {
        name: /Editar|Quitar|Agregar|Ordenar|Backup/,
      }),
    ).toBeNull();
  });

  it("lists the archived ones folded, with what they took", () => {
    setup({
      categories: categories.map((category) =>
        category.id === "k3" ? { ...category, archived: true } : category,
      ),
    });
    expect(
      screen.queryByText("Transporte", { selector: ".categories__name" }),
    ).toBeNull();
    // The list still adds it up.
    expect(totalOf("Gastos").textContent).toMatch(/56\.000/);
    fireEvent.click(screen.getByRole("button", { name: /1 archivada/ }));
    expect(rowOf("Transporte").textContent).toMatch(/20\.000.*1 gasto/);
  });
});

describe("StatsApp: what makes up a category", () => {
  const open = (name) => {
    fireEvent.click(screen.getByRole("button", { name }));
    return within(screen.getByRole("dialog"));
  };

  it("opens the month of a category: the card expenses and the movements, with its subcategories", () => {
    setup();
    const panel = open("Comida");
    expect(panel.getByRole("heading", { name: "Comida" })).toBeTruthy();
    expect(panel.getByText("2 gastos en dic 26")).toBeTruthy();
    const [bread, roast] = panel.getAllByRole("listitem");
    expect(bread.textContent).toMatch(
      /GastoPan05\/12\/2026 · Panadería\$\s6\.000/,
    );
    expect(roast.textContent).toMatch(
      /TarjetaAsado02\/12\/2026 · Visa\$\s30\.000/,
    );
    // A card expense carries the color of its card; a movement does not.
    expect(
      roast
        .querySelector(".card-list__chip")
        .style.getPropertyValue("--card-color"),
    ).toBe("#60a5fa");
    expect(bread.querySelector(".card-list__chip")).toBeNull();
    // Where each kind is changed.
    expect(
      panel
        .getByRole("link", { name: "Tarjetas de crédito" })
        .getAttribute("href"),
    ).toBe("/credit-card");
    expect(
      panel
        .getByRole("link", { name: "gestor de gastos" })
        .getAttribute("href"),
    ).toBe("/");
  });

  it("splits the month by where it came from and closes", () => {
    setup();
    const panel = open("Comida");
    expect(panel.getByText("De las tarjetas").nextSibling.textContent).toMatch(
      /30\.000/,
    );
    expect(
      panel.getByText("Del gestor de gastos").nextSibling.textContent,
    ).toMatch(/6\.000/);
    expect(panel.getByText("En nov 26").nextSibling.textContent).toMatch(
      /24\.000/,
    );
    fireEvent.click(panel.getByRole("button", { name: "Cerrar" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("names the installment of a purchase paid in several, and says when the month has nothing", () => {
    const fridge = {
      id: "e9",
      cardId: "c1",
      date: "2026-11-20",
      description: "Heladera",
      amount: 90000,
      installments: 3,
      categoryId: "k3",
    };
    setup({ cardExpenses: [...cardExpenses, fridge] });
    expect(
      open("Transporte").getByText("20/11/2026 · Visa · cuota 2/3"),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Cerrar" }));
    expect(open("Sueldo").getByText("1 ingreso en dic 26")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Cerrar" }));
    fireEvent.click(screen.getByRole("button", { name: "Mes siguiente" }));
    expect(
      open("Sueldo").getByText("No hay nada en esta categoría en ene 27."),
    ).toBeTruthy();
  });
  it("shows how it went in the last twelve months, with the average of the months that had something", () => {
    setup();
    const panel = open("Comida");
    expect(
      panel.getByRole("heading", { name: "Últimos 12 meses" }),
    ).toBeTruthy();
    // December: 30.000 of the card and 6.000 of bread; November: 24.000 of bread.
    expect(
      panel.getByText(
        /Promedio \$\s30\.000 por mes · con algo en 2 de 12 meses/,
      ),
    ).toBeTruthy();
    expect(
      panel.queryByRole("group", { name: "Moneda del gráfico" }),
    ).toBeNull();
  });

  it("goes back twelve months from the one on screen, and lets the dollars be drawn apart", () => {
    const coffee = {
      id: "m9",
      date: "2026-10-08",
      type: "expense",
      amount: 12.5,
      description: "Café",
      categoryId: "k1",
      currency: "USD",
    };
    setup({ movements: [...movements, coffee] });
    fireEvent.click(screen.getByRole("button", { name: "Mes anterior" }));
    const panel = open("Comida");
    // November back: only November had pesos.
    expect(
      panel.getByText(
        /Promedio \$\s24\.000 por mes · con algo en 1 de 12 meses/,
      ),
    ).toBeTruthy();
    fireEvent.click(panel.getByRole("button", { name: "USD" }));
    expect(
      panel.getByText(
        /Promedio US\$12\.50 por mes · con algo en 1 de 12 meses/,
      ),
    ).toBeTruthy();
  });
});

describe("StatsApp: a range of months", () => {
  it("adds up the last months, against as many months right before", () => {
    setup();
    fireEvent.click(screen.getByRole("button", { name: "3 meses" }));
    expect(screen.getByText("Montos de oct 26 – dic 26")).toBeTruthy();
    // Comida: 36.000 in December and 24.000 in November; nothing from July to September.
    expect(spentOf("Comida").textContent).toMatch(/60\.000nuevo/);
    expect(totalOf("Gastos").textContent).toMatch(
      /130\.000Nada en los 3 meses anteriores/,
    );
    expect(totalOf("Ingresos").textContent).toMatch(/1\.650\.000/);
  });

  it("starts the range in the month that is picked, and moves it with the arrows", () => {
    setup();
    fireEvent.click(screen.getByRole("button", { name: "Desde…" }));
    fireEvent.change(screen.getByLabelText("Primer mes del período"), {
      target: { value: "2026-11" },
    });
    expect(screen.getByText("Montos de nov 26 – dic 26")).toBeTruthy();
    expect(totalOf("Gastos").textContent).toMatch(/130\.000/);
    fireEvent.click(screen.getByRole("button", { name: "Mes anterior" }));
    // The start stays put: November alone.
    expect(screen.getByText("Montos de nov 26")).toBeTruthy();
    expect(totalOf("Gastos").textContent).toMatch(/74\.000/);
  });

  it("lists in the side panel everything of the range", () => {
    setup();
    fireEvent.click(screen.getByRole("button", { name: "3 meses" }));
    fireEvent.click(
      screen.getByText("Comida", { selector: ".categories__name" }),
    );
    expect(screen.getByText(/3 gastos en oct 26 – dic 26/)).toBeTruthy();
  });

  it("compares with another range of the same length", () => {
    setup();
    fireEvent.click(screen.getByRole("button", { name: "3 meses" }));
    fireEvent.click(screen.getByRole("button", { name: /Comparar/ }));
    fireEvent.change(screen.getByLabelText("Período con el que se compara"), {
      target: { value: "2026-11" },
    });
    // September to November: 24.000 of Comida, against 60.000.
    expect(spentOf("Comida").textContent).toMatch(/24\.000.*60\.000\+150%/);
    expect(totalOf("Gastos").textContent).toMatch(/vs\. sept 26 – nov 26/);
  });
});

describe("StatsApp: the charts", () => {
  it("shows how the months went and what each category took", () => {
    setup();
    expect(
      screen.getByRole("heading", { name: "Evolución por mes" }),
    ).toBeTruthy();
    const list = screen
      .getByRole("heading", { name: "Gastos por categoría" })
      .closest(".card");
    expect(list.querySelector(".category-chart__list").textContent).toMatch(
      /Comida.*36\.000\+50%/,
    );
  });

  it("leaves the charts of the whole app out on a card, which has only its own", () => {
    setup();
    fireEvent.click(screen.getByRole("button", { name: "Visa" }));
    expect(
      screen.queryByRole("heading", { name: "Evolución por mes" }),
    ).toBeNull();
    expect(
      screen.queryByRole("heading", { name: "Gastos por categoría" }),
    ).toBeNull();
    expect(screen.getByRole("heading", { name: /Gastos · Visa/ })).toBeTruthy();
  });

  it("shows what the cards spent over time and in each category", () => {
    setup();
    const cardsPart = screen.getByRole("region", { name: "Tarjetas" });
    expect(
      within(cardsPart).getByRole("heading", { name: /Gastos · Tarjetas/ }),
    ).toBeTruthy();
    // Only the asado of the card in December, against the gas of November.
    const list = within(cardsPart)
      .getByRole("heading", { name: "Tarjetas por categoría" })
      .closest(".card");
    expect(list.querySelector(".category-chart__list").textContent).toMatch(
      /Comida.*30\.000nuevo/,
    );
    expect(list.querySelector(".category-chart__list").textContent).not.toMatch(
      /Transporte/,
    );
  });

  it("has no cards part when only an account is counted", () => {
    setup({
      accounts: [
        {
          id: "a1",
          name: "Banco",
          color: "#60a5fa",
          currency: "ARS",
          balance: 0,
        },
      ],
      movements: movements.map((m) => ({ ...m, accountId: "a1" })),
    });
    fireEvent.click(screen.getByRole("button", { name: "Banco" }));
    expect(screen.queryByRole("region", { name: "Tarjetas" })).toBeNull();
  });
});

describe("StatsApp: the history of the budget", () => {
  const budget = {
    income: 0,
    groups: [
      { id: "g1", name: "Diario", color: "#f87171", percent: 10, categoryIds: ["k1"] },
      { id: "g2", name: "Viajes", color: "#60a5fa", amount: 60000, categoryIds: ["k3"] },
    ],
    past: [
      { until: "2026-10", groups: [{ id: "g1", name: "Diario", color: "#f87171", amount: 5000, categoryIds: ["k1"] }] },
    ],
  };
  // Something of two years ago, so there is more than a range to look at.
  const old = [
    { ...movements[1], id: "o1", date: "2024-10-05", amount: 8000 },
    { ...movements[1], id: "o2", date: "2026-10-05", amount: 9000 },
    { ...movements[1], id: "o3", date: "2026-01-05", amount: 5000 },
  ];
  const table = () => screen.getByRole("region", { name: "Historia de las partes" });
  const row = (name) =>
    within(table()).getByText(name).closest("tr").textContent.replace(/\s/g, " ");
  const months = () => within(table()).getAllByTitle("Ver este mes").map((each) => each.textContent);

  it("adds up every month against the parts it had, as far back as asked", () => {
    setup({ budget, movements: [...movements, ...old] });
    expect(months()).toHaveLength(12);
    expect(months().at(-1)).toBe("dic 26 (en curso)");
    // Ten months of 5.000, with October over, and November at 75.000: 24.000 + 9.000 + 5.000.
    expect(row("Diario")).toContain("Se pasó en 1 de 11 meses");
    expect(row("Diario")).toMatch(/\$ 38\.000de \$ 125\.000\$ 87\.000 sin usar$/);
    // This one was not there until November.
    expect(row("Viajes")).toMatch(/\$ 50\.000de \$ 60\.000\$ 10\.000 sin usar$/);

    fireEvent.click(within(table()).getByRole("button", { name: "Todo" }));
    expect(months()[0]).toBe("oct 24");
    expect(row("Diario")).toContain("Se pasó en 2 de 26 meses");
  });

  it("shows the month that is picked, and leaves with a filter: the budget is of the whole app", () => {
    setup({ budget });
    fireEvent.click(within(table()).getByRole("button", { name: "nov 26" }));
    expect(screen.getByText("Montos de nov 26")).toBeTruthy();
    expect(months()).toEqual(["nov 26", "dic 26 (en curso)"]);
    fireEvent.click(screen.getByRole("button", { name: "Visa" }));
    expect(screen.queryByRole("region", { name: "Historia de las partes" })).toBeNull();
  });

  it("is not there without a budget", () => {
    setup({ budget: { income: 0, groups: [] } });
    expect(screen.queryByRole("region", { name: "Historia de las partes" })).toBeNull();
  });
});

describe("the net worth", () => {
  const bank = {
    id: "a1",
    name: "Banco",
    color: "#60a5fa",
    currency: "ARS",
    balance: 200000,
  };
  const cash = {
    id: "t1",
    date: "2026-11-01",
    type: "deposit",
    amount: 100,
  };
  const panel = () => screen.getByRole("region", { name: "Tu plata hoy" });

  it("adds the accounts and the portfolio, and takes what the cards are owed", async () => {
    setup({ accounts: [bank], transactions: [cash] });
    // 200.000 + US$100 at 1.000 - the 30.000 of December.
    await waitFor(() =>
      expect(panel().querySelector("strong").textContent).toMatch(/270\.000/),
    );
    expect(panel().textContent).toMatch(/Cuentas\$\s200\.000/);
    expect(panel().textContent).toMatch(/Portfolio\$\s100\.000/);
    expect(panel().textContent).toMatch(/Este mes\$\s30\.000/);
  });

  it("shows it in dollars, and remembers it", async () => {
    setup({ accounts: [bank], transactions: [cash] });
    fireEvent.click(within(panel()).getByRole("button", { name: "USD" }));
    await waitFor(() =>
      expect(panel().querySelector("strong").textContent).toBe("US$270.00"),
    );
    expect(localStorage.getItem("accounts-currency")).toBe("USD");
  });

  it("does not count twice a part of the portfolio that an account has", async () => {
    const tied = {
      id: "a2",
      name: "Inversiones",
      color: "#4ade80",
      currency: "USD",
      balance: 0,
      portfolio: "stock",
    };
    setup({ accounts: [bank, tied], transactions: [cash] });
    await waitFor(() =>
      expect(panel().querySelector("strong").textContent).toMatch(/270\.000/),
    );
    expect(within(panel()).queryByRole("link", { name: "Portfolio" })).toBeNull();
  });

  it("stays the same when another month is on screen", async () => {
    setup({ accounts: [bank] });
    await waitFor(() =>
      expect(panel().querySelector("strong").textContent).toMatch(/170\.000/),
    );
    fireEvent.click(screen.getByRole("button", { name: "Mes anterior" }));
    expect(panel().querySelector("strong").textContent).toMatch(/170\.000/);
  });

  it("shows how it changed since the end of the months before", async () => {
    const pay = {
      id: "m9",
      date: "2026-10-20",
      type: "income",
      amount: 10000,
      description: "Venta",
      accountId: "a1",
    };
    setup({
      accounts: [bank],
      transactions: [cash],
      movements: [pay, { ...pay, id: "m10", date: "2026-12-04", amount: 5000 }],
    });
    const history = await screen.findByRole("group", {
      name: "Evolución del patrimonio",
    });
    // October had 210.000 and November the US$100 too; now, 5.000 more and the 30.000 owed.
    await waitFor(() =>
      expect(history.textContent).toMatch(
        /Desde fin de nov 26: -\$\s25\.000 · desde fin de oct 26: \+\$\s75\.000/,
      ),
    );
    expect(history.textContent).toMatch(/todo al dólar oficial de hoy/);
    // And account by account, below it.
    expect(within(panel()).getByRole("heading", { name: "Historia de las cuentas" })).toBeTruthy();
    expect(
      within(panel()).getByRole("list", { name: "Las cuentas del gráfico" }).textContent,
    ).toMatch(/Banco \+\$\s15\.000/);
  });

  it("has no history without a month that is over", async () => {
    setup({ accounts: [bank] });
    await waitFor(() =>
      expect(panel().querySelector("strong").textContent).toMatch(/170\.000/),
    );
    expect(
      screen.queryByRole("group", { name: "Evolución del patrimonio" }),
    ).toBeNull();
  });

  it("only says what falls due without accounts nor portfolio", () => {
    setup();
    expect(within(panel()).queryByText("Patrimonio hoy")).toBeNull();
    expect(panel().textContent).toMatch(/Falta pagar de las tarjetas/);
  });
});

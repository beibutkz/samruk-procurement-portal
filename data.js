// Seed data + persistence layer (localStorage). Prototype only — no real backend/auth.

const STORAGE_KEY = "skz_portal_state_v1";

const I18N = {
  ru: {
    appName: "Портал подачи заявок поставщиков",
    org: "АО «Самрук-Қазына»",
    role_supplier: "Поставщик",
    role_commission: "Член комиссии",
    role_admin: "Администратор",
    tab_procurements: "Закупки",
    tab_myApplications: "Мои заявки",
    tab_criteria: "Конструктор критериев",
    tab_scoring: "Оценка заявок",
    tab_protocol: "Протокол",
    tab_admin: "Управление закупками",
    tab_audit: "Журнал аудита",
    activeProcurements: "Активные закупки",
    deadline: "Приём заявок до",
    criteria: "Критерии",
    weight: "Вес",
    submitApplication: "Подать заявку",
    viewCriteria: "Критерии закупки",
    status_pending: "На рассмотрении",
    status_accepted: "Принята",
    status_rejected: "Отклонена",
    status_draft: "Черновик",
    status_published: "Опубликована",
  },
  kz: {
    appName: "Жеткізушілердің өтінім беру порталы",
    org: "«Самұрық-Қазына» АҚ",
    role_supplier: "Жеткізуші",
    role_commission: "Комиссия мүшесі",
    role_admin: "Әкімші",
    tab_procurements: "Сатып алулар",
    tab_myApplications: "Менің өтінімдерім",
    tab_criteria: "Критерийлер құрастырушысы",
    tab_scoring: "Өтінімдерді бағалау",
    tab_protocol: "Хаттама",
    tab_admin: "Сатып алуларды басқару",
    tab_audit: "Аудит журналы",
    activeProcurements: "Белсенді сатып алулар",
    deadline: "Өтінім қабылдау мерзімі",
    criteria: "Критерийлер",
    weight: "Салмағы",
    submitApplication: "Өтінім беру",
    viewCriteria: "Сатып алу критерийлері",
    status_pending: "Қарастырылуда",
    status_accepted: "Қабылданды",
    status_rejected: "Қабылданбады",
    status_draft: "Жоба",
    status_published: "Жарияланды",
  },
};

function seedState() {
  return {
    lang: "ru",
    role: "supplier",
    currentSupplierId: "sup-1",
    procurements: [
      {
        id: "proc-1",
        title: "Закупка служебных автомобилей (20 ед.)",
        status: "published", // draft | published
        deadline: "2026-09-01",
        description: "Поставка легковых автомобилей для нужд корпоративного автопарка.",
        criteria: [
          { id: "c1", name: "Цена", description: "Итоговая стоимость контракта, тенге", weight: 50, type: "formula", formula: "min_over_value", scale: null },
          { id: "c2", name: "Технические характеристики", description: "Соответствие тех. заданию", weight: 20, type: "expert", formula: null, scale: 10 },
          { id: "c3", name: "Гарантия и сервисное обслуживание", description: "Срок гарантии и качество сервиса", weight: 15, type: "expert", formula: null, scale: 10 },
          { id: "c4", name: "Сроки поставки", description: "Срок поставки, дней", weight: 10, type: "formula", formula: "min_over_value", scale: null },
          { id: "c5", name: "Деловая репутация и опыт", description: "Опыт аналогичных поставок", weight: 5, type: "expert", formula: null, scale: 10 },
        ],
      },
      {
        id: "proc-2",
        title: "Закупка офисной мебели",
        status: "published",
        deadline: "2026-08-25",
        description: "Поставка мебели для нового административного корпуса.",
        criteria: [
          { id: "c6", name: "Цена", description: "Итоговая стоимость контракта, тенге", weight: 60, type: "formula", formula: "min_over_value", scale: null },
          { id: "c7", name: "Качество материалов", description: "Оценка образцов", weight: 25, type: "expert", formula: null, scale: 10 },
          { id: "c8", name: "Сроки поставки", description: "Срок поставки, дней", weight: 15, type: "formula", formula: "min_over_value", scale: null },
        ],
      },
      {
        id: "proc-3",
        title: "Закупка IT-оборудования (черновик)",
        status: "draft",
        deadline: "2026-10-10",
        description: "Ноутбуки и периферия для новых сотрудников.",
        criteria: [
          { id: "c9", name: "Цена", description: "Итоговая стоимость", weight: 70, type: "formula", formula: "min_over_value", scale: null },
        ],
      },
    ],
    suppliers: [
      { id: "sup-1", name: "ТОО «АвтоТехСнаб»", bin: "870512300123" },
      { id: "sup-2", name: "ТОО «КазМоторс Сервис»", bin: "900214400456" },
      { id: "sup-3", name: "ИП «БелАвто Плюс»", bin: "780923500789" },
    ],
    applications: [
      {
        id: "app-1", procurementId: "proc-1", supplierId: "sup-1", status: "accepted",
        values: { c1: 8200000, c2: null, c4: 14 },
        expertScores: { c2: { "member-1": 8, "member-2": 9 }, c3: { "member-1": 7 }, c5: { "member-1": 9 } },
        submittedAt: "2026-08-01T09:12:00Z",
      },
      {
        id: "app-2", procurementId: "proc-1", supplierId: "sup-2", status: "accepted",
        values: { c1: 7800000, c4: 18 },
        expertScores: { c2: { "member-1": 6, "member-2": 7 }, c3: { "member-1": 8 }, c5: { "member-1": 6 } },
        submittedAt: "2026-08-02T14:30:00Z",
      },
      {
        id: "app-3", procurementId: "proc-1", supplierId: "sup-3", status: "pending",
        values: { c1: 8500000, c4: 12 },
        expertScores: { c2: { "member-1": 7 }, c3: {}, c5: { "member-1": 8 } },
        submittedAt: "2026-08-05T11:00:00Z",
      },
    ],
    auditLog: [
      { ts: "2026-08-01T08:00:00Z", actor: "Администратор", action: "Опубликована закупка «Закупка служебных автомобилей (20 ед.)»" },
      { ts: "2026-08-01T09:12:00Z", actor: "ТОО «АвтоТехСнаб»", action: "Подана заявка на закупку proc-1" },
      { ts: "2026-08-02T14:30:00Z", actor: "ТОО «КазМоторс Сервис»", action: "Подана заявка на закупку proc-1" },
    ],
    protocols: {}, // procurementId -> { publishedAt, rows: [...] }
  };
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch (e) { /* ignore corrupt state */ }
  const seeded = seedState();
  saveState(seeded);
  return seeded;
}

function saveState(state) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function resetState() {
  const seeded = seedState();
  saveState(seeded);
  return seeded;
}

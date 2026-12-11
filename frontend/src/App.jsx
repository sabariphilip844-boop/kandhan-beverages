import React, { useEffect, useMemo, useState } from "react";
import {
  LayoutDashboard, ShoppingCart, Package, Truck, Wallet, Users,
  Receipt, BarChart3, Settings, Search, Bell, Plus, TrendingUp,
  Menu, FileText, Save, Trash2, Download, FileSpreadsheet
} from "lucide-react";
import * as XLSX from "xlsx";
import "./App.css";
import { supabase } from "./supabaseClient";

const navigation = [
  { name: "Dashboard", icon: LayoutDashboard },
  { name: "Sales", icon: ShoppingCart },
  { name: "Purchases", icon: Truck },
  { name: "Inventory", icon: Package },
  { name: "Expenses", icon: Receipt },
  { name: "Customers", icon: Users },
  { name: "Suppliers", icon: Wallet },
  { name: "Profit & Loss", icon: BarChart3 },
  { name: "Reports", icon: FileText },
  { name: "Trip Sheet Import", icon: FileSpreadsheet },
  { name: "Daily Comparison", icon: BarChart3 },
  { name: "Settings", icon: Settings }
];

const flavours = [
  "Pineapple", "Green Apple", "Blueberry",
  "Panner", "Orange", "Lemon"
];
const bottles = ["Glass", "PET 210 ML", "PET 270 ML"];
const inventoryBottles = ["Glass", "PET", "PET 210 ML", "PET 270 ML"];
const fixedCategories = ["Rent", "EB", "Driver", "Loadman", "Other Fixed"];
const variableCategories = ["Transport", "Stationery", "Other Variable"];
const today = new Date().toISOString().slice(0, 10);
const currentMonth = today.slice(0, 7);

const readData = key => {
  try { return JSON.parse(localStorage.getItem(key) || "[]"); }
  catch { return []; }
};

const money = value =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2
  }).format(Number(value || 0));

function App() {
  const [active, setActive] = useState("Dashboard");
  const [menuOpen, setMenuOpen] = useState(false);
  const [month, setMonth] = useState(currentMonth);
  const [notice, setNotice] = useState("");

  const [sales, setSales] = useState(() => readData("kb_sales"));
  const [purchases, setPurchases] = useState(() => readData("kb_purchases"));
  const [expenses, setExpenses] = useState(() => readData("kb_expenses"));
  // Trip sheets are stored separately; they do not create duplicate Sales entries.
  const [tripSheets, setTripSheets] = useState(() => readData("kb_trip_sheets"));
  const [tripPreview, setTripPreview] = useState(null);

  const [shareRate, setShareRate] = useState(
    () => Number(localStorage.getItem("kb_share_rate") ?? 50)
  );
  const [cloudReady, setCloudReady] = useState(false);
  const [cloudUser, setCloudUser] = useState(null);


  const [sale, setSale] = useState({
    date: today, shop: "", address: "", payment: "Cash"
  });

  const [saleItems, setSaleItems] = useState([
    { flavour: "Pineapple", bottle: "Glass", qty: "1", rate: "" }
  ]);

  function updateSaleItem(index, key, value) {
    setSaleItems(items => items.map((item, i) =>
      i === index ? { ...item, [key]: value } : item
    ));
  }

  function addSaleItem() {
    setSaleItems(items => [
      ...items,
      { flavour: "Pineapple", bottle: "Glass", qty: "1", rate: "" }
    ]);
  }

  function removeSaleItem(index) {
    setSaleItems(items => items.filter((_, i) => i !== index));
  }

  const [purchase, setPurchase] = useState({
    date: today, supplier: "", flavour: "Pineapple",
    bottle: "Glass", qty: "1", rate: ""
  });

  const [expense, setExpense] = useState({
    date: today, type: "Fixed", category: "Rent",
    amount: "", note: ""
  });

  // Load the signed-in owner's cloud data before enabling local saves.
  useEffect(() => {
    let cancelled = false;

    async function loadCloudData() {
      const { data: authData, error: authError } = await supabase.auth.getUser();

      if (authError || !authData?.user) {
        if (!cancelled) setNotice("Please sign in again to access cloud data.");
        return;
      }

      const user = authData.user;
      const { data, error } = await supabase
        .from("kandhan_business_data")
        .select("*")
        .eq("id", user.id)
        .maybeSingle();

      if (error) {
        if (!cancelled) setNotice("Cloud data could not load: " + error.message);
        return;
      }

      if (data) {
        if (!cancelled) {
          setSales(Array.isArray(data.sales) ? data.sales : []);
          setPurchases(Array.isArray(data.purchases) ? data.purchases : []);
          setExpenses(Array.isArray(data.expenses) ? data.expenses : []);
          setTripSheets(Array.isArray(data.trip_sheets) ? data.trip_sheets : []);
          setShareRate(data.share_rate ?? 50);
        }
      } else {
        // First login: migrate this browser's existing records to the cloud.
        const initialData = {
          id: user.id,
          sales: readData("kb_sales"),
          purchases: readData("kb_purchases"),
          expenses: readData("kb_expenses"),
          trip_sheets: readData("kb_trip_sheets"),
          share_rate: Number(localStorage.getItem("kb_share_rate") ?? 50)
        };

        const { error: migrationError } = await supabase
          .from("kandhan_business_data")
          .upsert(initialData);

        if (migrationError) {
          if (!cancelled) setNotice("Initial cloud migration failed: " + migrationError.message);
          return;
        }

        if (!cancelled) {
          setSales(initialData.sales);
          setPurchases(initialData.purchases);
          setExpenses(initialData.expenses);
          setTripSheets(initialData.trip_sheets);
          setShareRate(initialData.share_rate);
        }
      }

      if (!cancelled) {
        setCloudUser(user);
        setCloudReady(true);
        setNotice("Cloud data connected successfully.");
      }
    }

    loadCloudData();

    return () => {
      cancelled = true;
    };
  }, []);

  // Keep a local backup and sync every change to the owner's cloud row.
  useEffect(() => {
    if (!cloudReady || !cloudUser) return;

    localStorage.setItem("kb_sales", JSON.stringify(sales));
    localStorage.setItem("kb_purchases", JSON.stringify(purchases));
    localStorage.setItem("kb_expenses", JSON.stringify(expenses));
    localStorage.setItem("kb_trip_sheets", JSON.stringify(tripSheets));
    localStorage.setItem("kb_share_rate", String(shareRate));

    const timer = setTimeout(async () => {
      const { error } = await supabase
        .from("kandhan_business_data")
        .upsert({
          id: cloudUser.id,
          sales,
          purchases,
          expenses,
          trip_sheets: tripSheets,
          share_rate: Number(shareRate) || 0,
          updated_at: new Date().toISOString()
        });

      if (error) setNotice("Cloud save failed: " + error.message);
    }, 700);

    return () => clearTimeout(timer);
  }, [cloudReady, cloudUser, sales, purchases, expenses, tripSheets, shareRate]);

  const monthSales = useMemo(
    () => sales.filter(x => x.date.startsWith(month)), [sales, month]
  );
  const monthPurchases = useMemo(
    () => purchases.filter(x => x.date.startsWith(month)), [purchases, month]
  );
  const inventorySummary = useMemo(() => {
    return flavours.flatMap(flavour =>
      inventoryBottles.map(bottle => {
        const purchased = purchases
          .filter(x => x.flavour === flavour && x.bottle === bottle)
          .reduce((sum, x) => sum + Number(x.qty || 0), 0);

        const sold = sales
          .filter(x => x.flavour === flavour && x.bottle === bottle)
          .reduce((sum, x) => sum + Number(x.qty || 0), 0);

        return {
          flavour,
          bottle,
          purchased,
          sold,
          stock: purchased - sold
        };
      })
    );
  }, [purchases, sales]);

  const totalStockPurchased = inventorySummary.reduce((sum, x) => sum + x.purchased, 0);
  const totalStockSold = inventorySummary.reduce((sum, x) => sum + x.sold, 0);
  const totalStockAvailable = inventorySummary.reduce((sum, x) => sum + x.stock, 0);

  const supplierSummary = useMemo(() => {
    const grouped = new Map();

    purchases.forEach(item => {
      const name = (item.supplier || "").trim() || "Unspecified Supplier";
      const key = name.toLowerCase();

      if (!grouped.has(key)) {
        grouped.set(key, {
          supplier: name,
          quantity: 0,
          amount: 0,
          entries: 0,
          lastDate: item.date
        });
      }

      const supplier = grouped.get(key);
      supplier.quantity += Number(item.qty) || 0;
      supplier.amount += Number(item.amount) || 0;
      supplier.entries += 1;

      if (item.date > supplier.lastDate) {
        supplier.lastDate = item.date;
      }
    });

    return [...grouped.values()].sort((a, b) =>
      b.amount - a.amount
    );
  }, [purchases]);

  const totalSupplierPurchases = supplierSummary.reduce(
    (sum, x) => sum + x.amount, 0
  );

  const monthExpenses = useMemo(
    () => expenses.filter(x => x.date.startsWith(month)), [expenses, month]
  );

  // Separate Trip Sheet dashboard summary; never added to Sales or P&L.
  const monthTripSheets = tripSheets.filter(item =>
    String(item.date || "").startsWith(month)
  );
  const tripSheetSalesTotal = monthTripSheets.reduce(
    (sum, item) => sum + (Number(item.summary?.sales) || 0), 0
  );
  const tripSheetCollectionsTotal = monthTripSheets.reduce(
    (sum, item) => sum + (Number(item.summary?.collections) || 0), 0
  );
  const tripSheetBottleTotal = monthTripSheets.reduce(
    (sum, item) => sum + (Number(item.summary?.overallSalesQty) || 0), 0
  );
  const tripSheetOutletTotal = monthTripSheets.reduce(
    (sum, item) => sum + (Array.isArray(item.rows) ? item.rows.length : 0), 0
  );

  // Match manual sales and Trip Sheet outlet rows by date + normalized shop name.
  const comparisonRows = (() => {
    const grouped = new Map();
    const normalize = value => String(value || "")
      .trim().toLowerCase().replace(/\\s+/g, " ");

    const getGroup = (date, shop) => {
      const normalizedShop = normalize(shop);
      const key = `${date}::${normalizedShop}`;
      if (!grouped.has(key)) {
        grouped.set(key, {
          key, date, shop: String(shop || "").trim(),
          manualSales: 0, manualQty: 0,
          tripSales: 0, tripQty: 0, tripCollections: 0,
          manualEntries: 0, tripEntries: 0
        });
      }
      return grouped.get(key);
    };

    monthSales.forEach(item => {
      const row = getGroup(item.date, item.shop);
      row.manualSales += Number(item.amount) || 0;
      row.manualQty += Number(item.qty) || 0;
      row.manualEntries += 1;
    });

    monthTripSheets.forEach(sheet => {
      (Array.isArray(sheet.rows) ? sheet.rows : []).forEach(item => {
        const row = getGroup(sheet.date, item.client);
        row.tripSales += Number(item.sales) || 0;
        row.tripQty += Number(item.salesQty) || 0;
        row.tripCollections += Number(item.collection) || 0;
        row.tripEntries += 1;
      });
    });

    return [...grouped.values()].map(row => {
      let status = "Matched";
      if (!row.manualEntries) status = "Missing Manual";
      else if (!row.tripEntries) status = "Missing Trip Sheet";
      else if (
        Math.abs(row.manualSales - row.tripSales) > 0.01 ||
        row.manualQty !== row.tripQty
      ) status = "Difference";

      return {
        ...row,
        salesDifference: row.manualSales - row.tripSales,
        qtyDifference: row.manualQty - row.tripQty,
        status
      };
    }).sort((a, b) =>
      a.date.localeCompare(b.date) || a.shop.localeCompare(b.shop)
    );
  })();

  const comparisonManualSales = comparisonRows.reduce((sum, x) => sum + x.manualSales, 0);
  const comparisonTripSales = comparisonRows.reduce((sum, x) => sum + x.tripSales, 0);
  const comparisonManualQty = comparisonRows.reduce((sum, x) => sum + x.manualQty, 0);
  const comparisonTripQty = comparisonRows.reduce((sum, x) => sum + x.tripQty, 0);
  const comparisonMatched = comparisonRows.filter(x => x.status === "Matched").length;
  const comparisonIssues = comparisonRows.length - comparisonMatched;

  const paymentSummary = ["Cash", "UPI", "Credit"].map(mode => ({
    mode,
    amount: monthSales.filter(x => x.payment === mode)
      .reduce((sum, x) => sum + (Number(x.amount) || 0), 0),
    quantity: monthSales.filter(x => x.payment === mode)
      .reduce((sum, x) => sum + (Number(x.qty) || 0), 0)
  }));

  const flavourSummary = flavours.map(flavour => ({
    flavour,
    quantity: monthSales.filter(x => x.flavour === flavour)
      .reduce((sum, x) => sum + (Number(x.qty) || 0), 0),
    amount: monthSales.filter(x => x.flavour === flavour)
      .reduce((sum, x) => sum + (Number(x.amount) || 0), 0)
  }));

  const bottleSummary = bottles.map(bottle => ({
    bottle,
    quantity: monthSales.filter(x => x.bottle === bottle)
      .reduce((sum, x) => sum + (Number(x.qty) || 0), 0),
    amount: monthSales.filter(x => x.bottle === bottle)
      .reduce((sum, x) => sum + (Number(x.amount) || 0), 0)
  }));

  const dailySalesSummary = Object.values(
    monthSales.reduce((groups, item) => {
      if (!groups[item.date]) groups[item.date] = { date: item.date, quantity: 0, amount: 0 };
      groups[item.date].quantity += Number(item.qty) || 0;
      groups[item.date].amount += Number(item.amount) || 0;
      return groups;
    }, {})
  ).sort((a, b) => a.date.localeCompare(b.date));

  const totalSales = monthSales.reduce((sum, x) => sum + x.amount, 0);
  const purchaseCost = monthPurchases.reduce((sum, x) => sum + x.amount, 0);
  const grossProfit = totalSales - purchaseCost;

  const fixedTotal = monthExpenses
    .filter(x => x.type === "Fixed")
    .reduce((sum, x) => sum + x.amount, 0);

  const variableTotal = monthExpenses
    .filter(x => x.type === "Variable")
    .reduce((sum, x) => sum + x.amount, 0);

  const totalExpenses = fixedTotal + variableTotal;
  const netProfit = grossProfit - totalExpenses;

  // All-time totals for the main Dashboard.
  const allTimeSales = sales.reduce((sum, x) => sum + (Number(x.amount) || 0), 0);
  const allTimePurchaseCost = purchases.reduce((sum, x) => sum + (Number(x.amount) || 0), 0);
  const allTimeFixedTotal = expenses
    .filter(x => x.type === "Fixed")
    .reduce((sum, x) => sum + (Number(x.amount) || 0), 0);
  const allTimeVariableTotal = expenses
    .filter(x => x.type === "Variable")
    .reduce((sum, x) => sum + (Number(x.amount) || 0), 0);
  const allTimeExpenses = allTimeFixedTotal + allTimeVariableTotal;
  const allTimeGrossProfit = allTimeSales - allTimePurchaseCost;
  const allTimeNetProfit = allTimeGrossProfit - allTimeExpenses;
  const allTimeCompanyShare = allTimeNetProfit > 0
    ? allTimeNetProfit * safeShareRate / 100 : 0;
  const allTimeKandhanBalance = allTimeNetProfit - allTimeCompanyShare;

  const safeShareRate = Math.min(100, Math.max(0, Number(shareRate) || 0));
  const companyShare = netProfit > 0 ? netProfit * safeShareRate / 100 : 0;
  const kandhanBalance = netProfit - companyShare;

  const updateSale = (key, value) =>
    setSale(old => ({ ...old, [key]: value }));

  const updatePurchase = (key, value) =>
    setPurchase(old => ({ ...old, [key]: value }));

  const supplierNames = [...new Set(
    purchases.map(item => (item.supplier || "").trim()).filter(Boolean)
  )];

  function handleSupplierChange(value) {
    const previous = purchases.find(item =>
      (item.supplier || "").trim().toLowerCase() === value.trim().toLowerCase()
    );

    setPurchase(old => ({
      ...old,
      supplier: value,
      ...(previous ? {
        flavour: previous.flavour || old.flavour,
        bottle: previous.bottle === "PET" ? "PET 210 ML" : (previous.bottle || old.bottle),
        rate: String(previous.rate ?? old.rate)
      } : {})
    }));
  }


  const updateExpense = (key, value) =>
    setExpense(old => ({ ...old, [key]: value }));

  function normalizeTripDate(value) {
    if (value instanceof Date && !Number.isNaN(value.getTime())) {
      return value.toISOString().slice(0, 10);
    }
    if (typeof value === "number") {
      const parsed = XLSX.SSF.parse_date_code(value);
      if (parsed) return `${parsed.y}-${String(parsed.m).padStart(2, "0")}-${String(parsed.d).padStart(2, "0")}`;
    }
    const text = String(value ?? "").trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text;
    const dmy = text.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
    if (dmy) return `${dmy[3]}-${String(dmy[2]).padStart(2, "0")}-${String(dmy[1]).padStart(2, "0")}`;
    return text;
  }

  async function previewTripSheet(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: "array", cellDates: true });
      const sheetName = workbook.SheetNames.find(name => name.trim().toLowerCase() === "route report") || workbook.SheetNames[0];
      if (!sheetName) throw new Error("No worksheet found in this Excel file.");

      const sheet = workbook.Sheets[sheetName];
      const grid = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: "", raw: true });
      if (grid.length < 11) throw new Error("The selected sheet does not look like the expected Trip Sheet.");

      // Route Report summary is in rows 2–5; transaction headings are on row 11.
      const date = normalizeTripDate(grid[1]?.[9] || grid[1]?.[8]);
      const route = String(grid[2]?.[9] || grid[2]?.[8] || "Unspecified Route").trim();
      const summary = {
        salesOpening: Number(grid[1]?.[1]) || 0,
        salesClosing: Number(grid[1]?.[2]) || 0,
        sales: Number(grid[1]?.[3]) || 0,
        balanceOpening: Number(grid[2]?.[1]) || 0,
        balanceClosing: Number(grid[2]?.[2]) || 0,
        balanceChange: Number(grid[2]?.[3]) || 0,
        collections: Number(grid[3]?.[9]) || 0,
        overallSalesQty: Number(grid[4]?.[9]) || 0
      };

      const headers = (grid[9] || []).map(value => String(value).trim().toLowerCase());
      const clientIndex = headers.findIndex(value => value.includes("client name"));
      if (clientIndex < 0) throw new Error('Could not find the "Client Name" column in row 11.');

      const rows = grid.slice(10).map((row, index) => {
        const client = String(row[clientIndex] || "").trim();
        if (!client) return null;
        return {
          id: `${date}-${index}-${crypto.randomUUID()}`,
          date,
          route,
          client,
          openingBalance: Number(row[0]) || 0,
          openingAsset: Number(row[1]) || 0,
          openingStatus: String(row[3] || "").trim(),
          sales: Number(row[4]) || 0,
          salesQty: Number(row[5]) || 0,
          collection: Number(row[6]) || 0,
          closingBalance: Number(row[7]) || 0,
          assetChange: Number(row[8]) || 0,
          closingAsset: Number(row[9]) || 0,
          closingStatus: String(row[10] || "").trim()
        };
      }).filter(Boolean);

      if (!rows.length) throw new Error("No customer rows found below the header.");
      setTripPreview({ fileName: file.name, sheetName, date, route, summary, rows });
      setNotice(`Preview ready: ${rows.length} outlet rows found. Review before importing.`);
    } catch (error) {
      setTripPreview(null);
      setNotice("Trip Sheet preview failed: " + error.message);
    }
    e.target.value = "";
  }

  function importTripSheet() {
    if (!tripPreview) return;
    const duplicate = tripSheets.some(item =>
      item.date === tripPreview.date && item.route.toLowerCase() === tripPreview.route.toLowerCase()
    );
    if (duplicate) {
      setNotice("This date and route already exist in Trip Sheet history. Duplicate import stopped.");
      return;
    }
    const record = {
      id: crypto.randomUUID(),
      importedAt: new Date().toISOString(),
      fileName: tripPreview.fileName,
      sheetName: tripPreview.sheetName,
      date: tripPreview.date,
      route: tripPreview.route,
      summary: tripPreview.summary,
      rows: tripPreview.rows
    };
    setTripSheets(old => [record, ...old]);
    setTripPreview(null);
    setNotice(`Trip Sheet imported: ${record.rows.length} outlet rows saved separately. Sales totals were not added to Sales history.`);
  }

  async function importSalesCsv(e) {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const content = (await file.text()).replace(/^\uFEFF/, "");
      const lines = content.split(/\r?\n/).filter(line => line.trim());

      const parseLine = (line) => {
        const result = [];
        let value = "";
        let quoted = false;

        for (let i = 0; i < line.length; i++) {
          const ch = line[i];
          if (ch === '"' && quoted && line[i + 1] === '"') {
            value += '"';
            i++;
          } else if (ch === '"') {
            quoted = !quoted;
          } else if (ch === "," && !quoted) {
            result.push(value.trim());
            value = "";
          } else {
            value += ch;
          }
        }
        result.push(value.trim());
        return result;
      };

      const headers = parseLine(lines[0]).map(x =>
        x.toLowerCase().trim().replace(/\s+/g, "_")
      );

      const required = ["date", "shop", "address", "payment", "flavour", "bottle", "qty", "rate"];
      const missing = required.filter(x => !headers.includes(x));

      if (missing.length) {
        throw new Error("Missing CSV columns: " + missing.join(", "));
      }

      const index = Object.fromEntries(required.map(x => [x, headers.indexOf(x)]));
      const seen = new Set(sales.map(x =>
        [x.date, x.shop, x.address, x.payment, x.flavour, x.bottle, x.qty, x.rate].join("|").toLowerCase()
      ));

      const imported = [];
      let skipped = 0;
      let invalid = 0;

      for (const line of lines.slice(1)) {
        const row = parseLine(line);
        const get = key => (row[index[key]] || "").trim();

        const date = get("date");
        const shop = get("shop");
        const address = get("address");
        const payment = get("payment");
        const flavour = get("flavour");
        const bottle = get("bottle");
        const qty = Number(get("qty"));
        const rate = Number(get("rate"));

        if (
          !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
          !shop || !address ||
          !["Cash", "UPI", "Credit"].includes(payment) ||
          !flavours.includes(flavour) ||
          !bottles.includes(bottle) ||
          !Number.isFinite(qty) || qty <= 0 ||
          !Number.isFinite(rate) || rate < 0
        ) {
          invalid++;
          continue;
        }

        const key = [date, shop, address, payment, flavour, bottle, qty, rate]
          .join("|").toLowerCase();

        if (seen.has(key)) {
          skipped++;
          continue;
        }

        seen.add(key);
        imported.push({
          id: crypto.randomUUID(),
          date, shop, address, payment, flavour, bottle,
          qty, rate, amount: qty * rate
        });
      }

      if (imported.length) {
        setSales(old => [...imported, ...old]);
      }

      setNotice(
        `Import complete: ${imported.length} added, ${skipped} duplicates skipped, ${invalid} invalid rows skipped.`
      );
    } catch (error) {
      setNotice("CSV import failed: " + error.message);
    }

    e.target.value = "";
  }

  function downloadFullBackup() {
    const backup = {
      app: "KANDHAN BEVERAGES",
      version: 1,
      createdAt: new Date().toISOString(),
      sales,
      purchases,
      expenses,
      tripSheets,
      shareRate
    };

    const blob = new Blob([JSON.stringify(backup, null, 2)], {
      type: "application/json"
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `Kandhan-Backup-${today}.json`;
    link.click();
    URL.revokeObjectURL(url);
    setNotice("Backup downloaded successfully.");
  }

  async function restoreFullBackup(e) {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const data = JSON.parse(await file.text());

      if (
        data.app !== "KANDHAN BEVERAGES" ||
        !Array.isArray(data.sales) ||
        !Array.isArray(data.purchases) ||
        !Array.isArray(data.expenses)
      ) {
        throw new Error("Invalid Kandhan backup file.");
      }

      if (!window.confirm("Restore this backup? Current saved records will be replaced.")) {
        e.target.value = "";
        return;
      }

      setSales(data.sales);
      setPurchases(data.purchases);
      setExpenses(data.expenses);
      if (Array.isArray(data.tripSheets)) setTripSheets(data.tripSheets);
      if (data.shareRate !== undefined) {
        setShareRate(data.shareRate);
      }

      setNotice("Backup restored. Please refresh the page once.");
    } catch (error) {
      setNotice("Restore failed: " + error.message);
    }

    e.target.value = "";
  }

  function saveSale(e) {
    e.preventDefault();

    if (!sale.shop.trim() || !sale.address.trim()) {
      setNotice("Shop name and address required.");
      return;
    }

    if (!saleItems.length) {
      setNotice("Add at least one product.");
      return;
    }

    const invalid = saleItems.some(item =>
      !item.flavour ||
      !item.bottle ||
      Number(item.qty) <= 0 ||
      item.rate === "" ||
      Number(item.rate) < 0
    );

    if (invalid) {
      setNotice("Check every product quantity and selling rate.");
      return;
    }

    const billId = crypto.randomUUID();
    const newRows = saleItems.map(item => {
      const qty = Number(item.qty);
      const rate = Number(item.rate);

      return {
        id: crypto.randomUUID(),
        billId,
        ...sale,
        ...item,
        qty,
        rate,
        amount: qty * rate
      };
    });

    setSales(old => [...newRows, ...old]);

    setSale({
      date: today, shop: "", address: "", payment: "Cash"
    });

    setSaleItems([
      { flavour: "Pineapple", bottle: "Glass", qty: "1", rate: "" }
    ]);

    setNotice("Complete bill saved successfully. Bill ID: " + billId.slice(0, 8));
  }

  function savePurchase(e) {
    e.preventDefault();

    if (Number(purchase.qty) <= 0 || purchase.rate === "" || Number(purchase.rate) < 0) {
      setNotice("Enter valid purchase quantity and cost.");
      return;
    }

    const qty = Number(purchase.qty);
    const rate = Number(purchase.rate);

    setPurchases(old => [{
      id: crypto.randomUUID(),
      ...purchase,
      qty,
      rate,
      amount: qty * rate
    }, ...old]);

    setPurchase({
      date: today, supplier: "", flavour: "Pineapple",
      bottle: "Glass", qty: "1", rate: ""
    });
    setNotice("Purchase entry saved successfully.");
  }

  function saveExpense(e) {
    e.preventDefault();

    if (expense.amount === "" || Number(expense.amount) < 0) {
      setNotice("Enter a valid expense amount.");
      return;
    }

    setExpenses(old => [{
      id: crypto.randomUUID(),
      ...expense,
      amount: Number(expense.amount)
    }, ...old]);

    setExpense({
      date: today, type: "Fixed",
      category: "Rent", amount: "", note: ""
    });
    setNotice("Expense saved successfully.");
  }

  function deleteEntry(type, id) {
    if (!window.confirm("Are you sure you want to delete this entry?")) return;

    if (type === "sale") setSales(old => old.filter(x => x.id !== id));
    if (type === "purchase") setPurchases(old => old.filter(x => x.id !== id));
    if (type === "expense") setExpenses(old => old.filter(x => x.id !== id));
  }

  function exportReport() {
    const rows = [
      ["KANDHAN BEVERAGES - MONTHLY PROFIT AND LOSS", month],
      ["Total Sales", totalSales],
      ["Purchase Cost", purchaseCost],
      ["Gross Profit", grossProfit],
      ["Fixed Expenses", fixedTotal],
      ["Variable Expenses", variableTotal],
      ["Total Expenses", totalExpenses],
      ["Net Profit / Loss", netProfit],
      ["Company Share Percentage", safeShareRate],
      ["Company Share", companyShare],
      ["Kandhan Balance", kandhanBalance]
    ];

    const csv = rows.map(row =>
      row.map(value => `"${String(value).replaceAll('"', '""')}"`).join(",")
    ).join("\n");

    const url = URL.createObjectURL(
      new Blob([csv], { type: "text/csv;charset=utf-8" })
    );

    const a = document.createElement("a");
    a.href = url;
    a.download = `Kandhan-PnL-${month}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const field = (label, control, wide = false) => (
    <label className={wide ? "kb-wide" : ""}>
      {label}
      {control}
    </label>
  );

  function renderRecords(rows, columns, type) {
    if (!rows.length) return <div className="kb-empty">No entries for this month.</div>;

    const labels = {
      date: "Date", shop: "Shop", supplier: "Supplier",
      flavour: "Flavour", bottle: "Bottle", qty: "Qty",
      amount: "Amount", payment: "Payment",
      category: "Category", type: "Type", note: "Notes"
    };

    return (
      <div className="kb-table-wrap">
        <table>
          <thead>
            <tr>
              {columns.map(c => <th key={c}>{labels[c]}</th>)}
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(row => (
              <tr key={row.id}>
                {columns.map(c => (
                  <td key={c}>{c === "amount" ? money(row[c]) : row[c]}</td>
                ))}
                <td>
                  <button className="kb-delete" onClick={() => deleteEntry(type, row.id)}>
                    <Trash2 size={15}/>
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  function renderForm(title, description, fields, onSubmit, buttonText) {
    return (
      <div className="panel kb-module">
        <h3>{title}</h3>
        <p className="kb-muted">{description}</p>
        <form className="kb-form" onSubmit={onSubmit}>
          {fields}
          <button className="primary-button" type="submit">
            <Save size={16}/> {buttonText}
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="app-shell">
      <aside className={`sidebar ${menuOpen ? "sidebar-open" : ""}`}>
        <div className="brand">
          <img src="/assets/kandhan-logo.png" alt="Kandhan Logo" className="brand-logo-image" />
          <div><h2>KANDHAN</h2><span>BEVERAGES</span></div>
        </div>
        <div className="nav-label">MAIN MENU</div>
        <nav>
          {navigation.map(({ name, icon: Icon }) => (
            <button key={name}
              className={`nav-item ${active === name ? "active" : ""}`}
              onClick={() => { setActive(name); setMenuOpen(false); }}>
              <Icon size={19}/><span>{name}</span>
            </button>
          ))}
        </nav>
        <div className="sidebar-footer">
          <div className="status-dot"/>
          <div><strong>Business Active</strong><span>Franchise Management</span></div>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <button className="mobile-menu" onClick={() => setMenuOpen(!menuOpen)}>
            <Menu/>
          </button>
          <div className="breadcrumb">Workspace / <strong>{active}</strong></div>
          <div className="top-actions">
            <div className="profile">
              <div className="avatar">KB</div>
              <div className="profile-info">
                <strong>Kandhan Beverages</strong>
                <span>Business Owner</span>
              </div>
            </div>
          </div>
        </header>

        <section className="content">
          <div className="welcome-row">
            <div>
              <span className="eyebrow">KANDHAN BEVERAGES</span>
              <h1>{active}</h1>
              <p>Business management and monthly financial reporting.</p>
            </div>
            <div className="kb-month-picker">
              <span>Report month</span>
              <input type="month" value={month} onChange={e => setMonth(e.target.value)}/>
            </div>
          </div>

          {notice && (
            <div className="kb-notice" onClick={() => setNotice("")}>
              {notice} <b>×</b>
            </div>
          )}

          {active === "Dashboard" && (
            <>
              <div className="date-strip">
                <span>All-time business overview</span>
                <span className="period">All recorded dates</span>
              </div>
              <div className="metrics-grid">
                {[
                  ["Total Sales", allTimeSales, ShoppingCart],
                  ["Purchase Cost", allTimePurchaseCost, Truck],
                  ["Gross Profit", allTimeGrossProfit, BarChart3],
                  ["Net Profit / Loss", allTimeNetProfit, TrendingUp]
                ].map(([title, value, Icon]) => (
                  <div className="metric-card" key={title}>
                    <div className="metric-top">
                      <span>{title}</span>
                      <div className="metric-icon"><Icon size={20}/></div>
                    </div>
                    <h2 className={value < 0 ? "kb-negative" : ""}>{money(value)}</h2>
                    <p>All recorded entries</p>
                  </div>
                ))}
              </div>

              <div className="panel kb-module">
                <div className="panel-heading">
                  <div>
                    <h3>Trip Sheet Summary</h3>
                    <p>Imported route report totals · {month}</p>
                  </div>
                  <FileText />
                </div>
                {monthTripSheets.length === 0 ? (
                  <div className="kb-empty">
                    No Trip Sheet imported for this month. Select the correct report month or import a Trip Sheet.
                  </div>
                ) : (
                  <div className="metrics-grid">
                    {[
                      ["Trip Sheet Sales", money(tripSheetSalesTotal), ShoppingCart],
                      ["Collections", money(tripSheetCollectionsTotal), Wallet],
                      ["Total Bottles", tripSheetBottleTotal.toLocaleString("en-IN"), Package],
                      ["Outlet Count", tripSheetOutletTotal.toLocaleString("en-IN"), Users]
                    ].map(([title, value, Icon]) => (
                      <div className="metric-card" key={title}>
                        <div className="metric-top">
                          <span>{title}</span>
                          <div className="metric-icon"><Icon size={20}/></div>
                        </div>
                        <h2>{value}</h2>
                        <p>{monthTripSheets.length} imported Trip Sheet(s)</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="secondary-grid">
                <div className="panel">
                  <div className="panel-heading">
                    <div><h3>Monthly Expenses</h3><p>Fixed and variable costs</p></div>
                    <Receipt/>
                  </div>
                  <div className="finance-list">
                    <div><span>Fixed Expenses</span><strong>{money(allTimeFixedTotal)}</strong></div>
                    <div><span>Variable Expenses</span><strong>{money(allTimeVariableTotal)}</strong></div>
                    <div><span>Total Expenses</span><strong>{money(allTimeExpenses)}</strong></div>
                  </div>
                </div>
                <div className="panel">
                  <div className="panel-heading">
                    <div><h3>Company Share</h3><p>Separate profit allocation</p></div>
                    <Wallet/>
                  </div>
                  <div className="finance-list">
                    <div><span>Share Rate</span><strong>{safeShareRate}%</strong></div>
                    <div><span>Company Share</span><strong>{money(allTimeCompanyShare)}</strong></div>
                    <div><span>Kandhan Balance</span><strong>{money(allTimeKandhanBalance)}</strong></div>
                  </div>
                </div>
              </div>
              <div className="panel report-panel">
                <div>
                  <h3>Monthly Profit & Loss</h3>
                  <p>View and export your monthly franchise financial statement.</p>
                </div>
                <button className="primary-button" onClick={() => setActive("Profit & Loss")}>
                  View P&L
                </button>
              </div>
            </>
          )}

          {active === "Sales" && (
            <>
              {renderForm(
                "New Sales Entry",
                "Shop-wise sales. Historical dates are allowed.",
                <>
                  {field("Sale Date", <input type="date" value={sale.date} onChange={e => updateSale("date", e.target.value)} required/>)}
                  {field("Shop Name", <input value={sale.shop} onChange={e => updateSale("shop", e.target.value)} required placeholder="Shop name"/>)}
                  {field("Shop Address", <input value={sale.address} onChange={e => updateSale("address", e.target.value)} required placeholder="Full address"/>, true)}
                  {field("Payment Mode", <select value={sale.payment} onChange={e => updateSale("payment", e.target.value)}><option>Cash</option><option>UPI</option><option>Credit</option></select>)}
                  <div className="kb-wide">
                    <h3>Products in this Bill</h3>
                    {saleItems.map((item, index) => (
                      <div className="panel kb-module" key={index} style={{ marginBottom: 12 }}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                          <strong>Product {index + 1}</strong>
                          {saleItems.length > 1 && (
                            <button type="button" className="kb-delete"
                              onClick={() => removeSaleItem(index)}>Remove</button>
                          )}
                        </div>
                        {field("Flavour", <select value={item.flavour}
                          onChange={e => updateSaleItem(index, "flavour", e.target.value)}>
                          {flavours.map(x => <option key={x}>{x}</option>)}
                        </select>)}
                        {field("Bottle Type", <select value={item.bottle}
                          onChange={e => updateSaleItem(index, "bottle", e.target.value)}>
                          {bottles.map(x => <option key={x}>{x}</option>)}
                        </select>)}
                        {field("Quantity", <input type="number" min="1" value={item.qty}
                          onChange={e => updateSaleItem(index, "qty", e.target.value)} required />)}
                        {field("Selling Rate / Bottle (₹)", <input type="number" min="0" step="0.01"
                          value={item.rate}
                          onChange={e => updateSaleItem(index, "rate", e.target.value)} required />)}
                        <strong>Line Total: {money((Number(item.qty) || 0) * (Number(item.rate) || 0))}</strong>
                      </div>
                    ))}
                    <button type="button" className="secondary-button" onClick={addSaleItem}>
                      + Add Another Flavour / Bottle
                    </button>
                    <h3 style={{ textAlign: "right" }}>
                      Bill Total: {money(saleItems.reduce(
                        (sum, item) => sum + (Number(item.qty) || 0) * (Number(item.rate) || 0), 0
                      ))}
                    </h3>
                  </div>
                </>,
                saveSale,
                "Save Sales"
              )}
              <div className="panel kb-module">
                <h3>Import Sales from CSV</h3>
                <p className="kb-muted">Upload a CSV file with your sales records. Duplicate and invalid rows are skipped.</p>
                <label className="kb-wide">
                  Select CSV File
                  <input type="file" accept=".csv,text/csv" onChange={importSalesCsv}/>
                </label>
                <p className="kb-muted">Required columns: date, shop, address, payment, flavour, bottle, qty, rate</p>
                <p className="kb-muted">Date format: YYYY-MM-DD. Payment: Cash / UPI / Credit. Flavours: Pineapple, Green Apple, Blueberry, Panner, Orange, Lemon. Bottle: Glass / PET.</p>
              </div>

              <div className="panel kb-module">
                <h3>Sales History – {month}</h3>
                {renderRecords(monthSales, ["date", "shop", "flavour", "bottle", "qty", "amount", "payment"], "sale")}
              </div>
            </>
          )}

          {active === "Purchases" && (
            <>
              {renderForm(
                "Purchase Cost Entry",
                "Record the actual purchase cost of bottles.",
                <>
                  {field("Purchase Date", <input type="date" value={purchase.date} onChange={e => updatePurchase("date", e.target.value)} required/>)}
                  {field("Supplier Name", <>
                    <input
                      list="kb-supplier-list"
                      value={purchase.supplier}
                      onChange={e => handleSupplierChange(e.target.value)}
                      placeholder="Type or select supplier name"
                    />
                    <datalist id="kb-supplier-list">
                      {supplierNames.map(name => <option key={name} value={name} />)}
                    </datalist>
                  </>)}
                  {field("Flavour", <select value={purchase.flavour} onChange={e => updatePurchase("flavour", e.target.value)}>{flavours.map(x => <option key={x}>{x}</option>)}</select>)}
                  {field("Bottle Type", <select value={purchase.bottle} onChange={e => updatePurchase("bottle", e.target.value)}>{bottles.map(x => <option key={x}>{x}</option>)}</select>)}
                  {field("Quantity", <input type="number" min="1" value={purchase.qty} onChange={e => updatePurchase("qty", e.target.value)} required/>)}
                  {field("Purchase Cost / Unit (₹)", <input type="number" min="0" step="0.01" value={purchase.rate} onChange={e => updatePurchase("rate", e.target.value)} required/>)}
                </>,
                savePurchase,
                "Save Purchase"
              )}
              <div className="panel kb-module">
                <h3>Purchase History – {month}</h3>
                {renderRecords(monthPurchases, ["date", "supplier", "flavour", "bottle", "qty", "amount"], "purchase")}
              </div>
            </>
          )}

          {active === "Expenses" && (
            <>
              {renderForm(
                "Expense Entry",
                "Fixed and variable expenses are calculated separately.",
                <>
                  {field("Expense Date", <input type="date" value={expense.date} onChange={e => updateExpense("date", e.target.value)} required/>)}
                  {field("Expense Type", <select value={expense.type} onChange={e => {
                    const type = e.target.value;
                    updateExpense("type", type);
                    updateExpense("category", type === "Fixed" ? "Rent" : "Transport");
                  }}><option>Fixed</option><option>Variable</option></select>)}
                  {field("Expense Category", <select value={expense.category} onChange={e => updateExpense("category", e.target.value)}>
                    {(expense.type === "Fixed" ? fixedCategories : variableCategories).map(x => <option key={x}>{x}</option>)}
                  </select>)}
                  {field("Amount (₹)", <input type="number" min="0" step="0.01" value={expense.amount} onChange={e => updateExpense("amount", e.target.value)} required/>)}
                  {field("Notes", <input value={expense.note} onChange={e => updateExpense("note", e.target.value)} placeholder="Optional details"/>, true)}
                </>,
                saveExpense,
                "Save Expense"
              )}
              <div className="panel kb-module">
                <h3>Expense History – {month}</h3>
                {renderRecords(monthExpenses, ["date", "type", "category", "amount", "note"], "expense")}
              </div>
            </>
          )}

          {active === "Profit & Loss" && (
            <div className="panel kb-pnl">
              <div className="kb-pnl-heading">
                <div>
                  <span>MONTHLY FINANCIAL STATEMENT</span>
                  <h2>KANDHAN BEVERAGES</h2>
                  <p>Profit & Loss – {month}</p>
                </div>
                <button className="secondary-button kb-no-print" onClick={exportReport}>
                  <Download size={16}/> Export CSV
                </button>
              </div>

              <div className="kb-pnl-lines">
                <h4>SALES AND PURCHASE COST</h4>
                <PnlRow label="Total Sales" value={totalSales}/>
                <PnlRow label="Less: Purchase Cost" value={-purchaseCost}/>
                <PnlRow label="GROSS PROFIT" value={grossProfit} strong/>

                <h4>FIXED EXPENSES</h4>
                {fixedCategories.map(category => (
                  <PnlRow key={category} label={category} value={-monthExpenses.filter(x => x.type === "Fixed" && x.category === category).reduce((s, x) => s + x.amount, 0)}/>
                ))}
                <PnlRow label="Total Fixed Expenses" value={-fixedTotal} strong/>

                <h4>VARIABLE EXPENSES</h4>
                {variableCategories.map(category => (
                  <PnlRow key={category} label={category} value={-monthExpenses.filter(x => x.type === "Variable" && x.category === category).reduce((s, x) => s + x.amount, 0)}/>
                ))}
                <PnlRow label="Total Variable Expenses" value={-variableTotal} strong/>

                <div className={`kb-net-row ${netProfit < 0 ? "kb-loss" : ""}`}>
                  <span>NET PROFIT / LOSS</span>
                  <strong>{money(netProfit)}</strong>
                </div>

                <h4>COMPANY SHARE – SEPARATE</h4>
                <label className="kb-share-input">
                  Company Share Percentage (%)
                  <input type="number" min="0" max="100" value={shareRate} onChange={e => setShareRate(e.target.value)}/>
                </label>
                <PnlRow label={`Company Share (${safeShareRate}%)`} value={companyShare}/>
                <PnlRow label="KANDHAN BALANCE AFTER COMPANY SHARE" value={kandhanBalance} strong/>
              </div>

              <div className="kb-pnl-actions kb-no-print">
                <button className="primary-button" onClick={() => window.print()}>
                  <FileText size={16}/> Print / Save PDF
                </button>
              </div>
              <p className="kb-disclaimer">Calculated from saved entries for the selected month. Verify all source records before submitting an official report.</p>
            </div>
          )}

          {active === "Inventory" && (
            <>
              <div className="metrics-grid">
                <div className="metric-card">
                  <div className="metric-top"><span>Total Purchased</span><Package/></div>
                  <h2>{totalStockPurchased.toLocaleString("en-IN")}</h2>
                  <p>Bottles recorded</p>
                </div>
                <div className="metric-card">
                  <div className="metric-top"><span>Total Sold</span><ShoppingCart/></div>
                  <h2>{totalStockSold.toLocaleString("en-IN")}</h2>
                  <p>Bottles recorded</p>
                </div>
                <div className="metric-card">
                  <div className="metric-top"><span>Available Stock</span><Package/></div>
                  <h2 className={totalStockAvailable < 0 ? "kb-negative" : ""}>{totalStockAvailable.toLocaleString("en-IN")}</h2>
                  <p>Purchased minus sold</p>
                </div>
              </div>

              <div className="panel kb-module">
                <h3>Flavour-wise Stock Summary</h3>
                <p className="kb-muted">All recorded purchases and sales, across all dates.</p>
                <div className="kb-table-wrap">
                  <table>
                    <thead>
                      <tr><th>Flavour</th><th>Bottle Type</th><th>Purchased</th><th>Sold</th><th>Available</th><th>Status</th></tr>
                    </thead>
                    <tbody>
                      {inventorySummary.map(x => (
                        <tr key={`${x.flavour}-${x.bottle}`}>
                          <td>{x.flavour}</td>
                          <td>{x.bottle}</td>
                          <td>{x.purchased.toLocaleString("en-IN")}</td>
                          <td>{x.sold.toLocaleString("en-IN")}</td>
                          <td className={x.stock < 0 ? "kb-negative" : ""}>{x.stock.toLocaleString("en-IN")}</td>
                          <td>{x.stock < 0 ? "Check records" : x.stock === 0 ? "Out of stock" : "Available"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="panel kb-module">
                <h3>Purchase Entries – Delete Records</h3>
                <p className="kb-muted">All dates. Delete only the entry you select.</p>
                {renderRecords(
                  [...purchases].sort((a, b) => String(b.date || "").localeCompare(String(a.date || ""))),
                  ["date", "supplier", "flavour", "bottle", "qty", "amount"],
                  "purchase"
                )}
              </div>

              <div className="panel kb-module">
                <h3>Sales Entries – Delete Records</h3>
                <p className="kb-muted">All dates. Deleting a sale also updates stock and cloud data.</p>
                {renderRecords(
                  [...sales].sort((a, b) => String(b.date || "").localeCompare(String(a.date || ""))),
                  ["date", "shop", "flavour", "bottle", "qty", "amount", "payment"],
                  "sale"
                )}
              </div>

              <div className="panel kb-module">
                <h3>Quick Actions</h3>
                <button className="primary-button" onClick={() => setActive("Purchases")}>Add Purchase</button>
                <button className="secondary-button" onClick={() => setActive("Sales")}>Add Sales</button>
              </div>
            </>
          )}

          {active === "Customers" && (
            <div className="panel module-placeholder">
              <Users/>
              <h2>Customer Records</h2>
              <p>Shop-wise sales are currently recorded in the Sales section.</p>
              <button className="primary-button" onClick={() => setActive("Sales")}>Go to Sales</button>
            </div>
          )}

          {active === "Suppliers" && (
            <>
              <div className="metrics-grid">
                <div className="metric-card">
                  <div className="metric-top"><span>Total Suppliers</span><Truck/></div>
                  <h2>{supplierSummary.length}</h2>
                  <p>Based on purchase records</p>
                </div>
                <div className="metric-card">
                  <div className="metric-top"><span>Total Purchase Value</span><Package/></div>
                  <h2>{money(totalSupplierPurchases)}</h2>
                  <p>All recorded purchases</p>
                </div>
              </div>

              <div className="panel kb-module">
                <div className="panel-heading">
                  <div>
                    <h3>Supplier Directory</h3>
                    <p>Automatically grouped from purchase entries</p>
                  </div>
                  <Truck/>
                </div>
                <div className="kb-table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Supplier</th>
                        <th>Entries</th>
                        <th>Total Quantity</th>
                        <th>Purchase Value</th>
                        <th>Last Purchase</th>
                      </tr>
                    </thead>
                    <tbody>
                      {supplierSummary.length === 0 ? (
                        <tr><td colSpan="5">No supplier purchases recorded yet.</td></tr>
                      ) : supplierSummary.map(x => (
                        <tr key={x.supplier.toLowerCase()}>
                          <td>{x.supplier}</td>
                          <td>{x.entries}</td>
                          <td>{x.quantity.toLocaleString("en-IN")}</td>
                          <td>{money(x.amount)}</td>
                          <td>{x.lastDate}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="panel kb-module">
                <h3>Selected Month Purchase History – {month}</h3>
                {renderRecords(monthPurchases, ["date", "supplier", "flavour", "bottle", "qty", "amount"], "purchase")}
                <button className="primary-button" onClick={() => setActive("Purchases")}>
                  <Plus size={16}/> Add Purchase
                </button>
              </div>
            </>
          )}

          {active === "Reports" && (
            <>
              <div className="panel kb-module">
                <div className="panel-heading">
                  <div>
                    <h3>Sales Reports – {month}</h3>
                    <p>Payment and product breakdown for the selected month</p>
                  </div>
                  <FileText/>
                </div>
                <div className="finance-list">
                  <div><span>Total Sales</span><strong>{money(totalSales)}</strong></div>
                  <div><span>Total Bottles Sold</span><strong>{monthSales.reduce((sum, x) => sum + (Number(x.qty) || 0), 0).toLocaleString("en-IN")}</strong></div>
                </div>
              </div>

              <div className="panel kb-module">
                <h3>Payment Mode Summary</h3>
                <div className="kb-table-wrap">
                  <table>
                    <thead><tr><th>Payment Mode</th><th>Bottles</th><th>Sales Amount</th></tr></thead>
                    <tbody>
                      {paymentSummary.map(x => (
                        <tr key={x.mode}>
                          <td>{x.mode}</td><td>{x.quantity.toLocaleString("en-IN")}</td><td>{money(x.amount)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="panel kb-module">
                <h3>Flavour-wise Sales</h3>
                <div className="kb-table-wrap">
                  <table>
                    <thead><tr><th>Flavour</th><th>Quantity</th><th>Sales Amount</th></tr></thead>
                    <tbody>
                      {flavourSummary.map(x => (
                        <tr key={x.flavour}>
                          <td>{x.flavour}</td><td>{x.quantity.toLocaleString("en-IN")}</td><td>{money(x.amount)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="panel kb-module">
                <h3>Bottle Type Summary</h3>
                <div className="kb-table-wrap">
                  <table>
                    <thead><tr><th>Bottle Type</th><th>Quantity</th><th>Sales Amount</th></tr></thead>
                    <tbody>
                      {bottleSummary.map(x => (
                        <tr key={x.bottle}>
                          <td>{x.bottle}</td><td>{x.quantity.toLocaleString("en-IN")}</td><td>{money(x.amount)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="panel kb-module">
                <h3>Daily Sales Summary</h3>
                <div className="kb-table-wrap">
                  <table>
                    <thead><tr><th>Date</th><th>Bottles Sold</th><th>Sales Amount</th></tr></thead>
                    <tbody>
                      {dailySalesSummary.length === 0 ? (
                        <tr><td colSpan="3">No sales recorded for this month.</td></tr>
                      ) : dailySalesSummary.map(x => (
                        <tr key={x.date}>
                          <td>{x.date}</td><td>{x.quantity.toLocaleString("en-IN")}</td><td>{money(x.amount)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="panel kb-module">
                <h3>Download Reports</h3>
                <button className="primary-button" onClick={exportReport}>
                  <Download size={16}/> Export Profit & Loss CSV
                </button>
                <button className="secondary-button" onClick={() => setActive("Profit & Loss")}>
                  View Profit & Loss
                </button>
              </div>
            </>
          )}

          {active === "Trip Sheet Import" && (
            <>
              <div className="panel kb-module">
                <h3>Import Trip Sheet Excel</h3>
                <p className="kb-muted">Upload the Route Report Excel (.xlsx or .xls). The app previews the summary and outlet rows before saving.</p>
                <label className="kb-wide">
                  Select Trip Sheet Excel
                  <input type="file" accept=".xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel" onChange={previewTripSheet}/>
                </label>
                <p className="kb-muted">Expected worksheet: Route Report. Required detail header: Client Name. Imported records stay separate from Sales, Purchases and Profit &amp; Loss to prevent double counting.</p>
              </div>

              {tripPreview && (
                <div className="panel kb-module">
                  <h3>Excel Preview – {tripPreview.date}</h3>
                  <p className="kb-muted">{tripPreview.fileName} · {tripPreview.sheetName} · Route: {tripPreview.route}</p>
                  <div className="finance-list">
                    <div><span>Trip Sheet Sales</span><strong>{money(tripPreview.summary.sales)}</strong></div>
                    <div><span>Collections</span><strong>{money(tripPreview.summary.collections)}</strong></div>
                    <div><span>Overall Sales Qty</span><strong>{tripPreview.summary.overallSalesQty.toLocaleString("en-IN")}</strong></div>
                    <div><span>Closing Balance Change</span><strong>{money(tripPreview.summary.balanceChange)}</strong></div>
                    <div><span>Outlet Rows</span><strong>{tripPreview.rows.length}</strong></div>
                  </div>
                  <div className="kb-table-wrap">
                    <table>
                      <thead><tr><th>Client</th><th>Sales Qty</th><th>Sales</th><th>Collection</th><th>Closing Balance</th></tr></thead>
                      <tbody>
                        {tripPreview.rows.slice(0, 12).map(row => (
                          <tr key={row.id}>
                            <td>{row.client}</td><td>{row.salesQty.toLocaleString("en-IN")}</td>
                            <td>{money(row.sales)}</td><td>{money(row.collection)}</td><td>{money(row.closingBalance)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {tripPreview.rows.length > 12 && <p className="kb-muted">Showing first 12 of {tripPreview.rows.length} outlet rows in preview.</p>}
                  <button className="primary-button" onClick={importTripSheet}><Save size={16}/> Confirm Import</button>
                  <button className="secondary-button" onClick={() => setTripPreview(null)}>Cancel Preview</button>
                </div>
              )}

              <div className="panel kb-module">
                <h3>Imported Trip Sheet History</h3>
                {tripSheets.length === 0 ? (
                  <div className="kb-empty">No Trip Sheets imported yet.</div>
                ) : tripSheets.map(item => (
                  <div className="finance-list" key={item.id}>
                    <div><span>{item.date} · {item.route}</span><strong>{money(item.summary.sales)}</strong></div>
                    <div><span>{item.rows.length} outlet rows · Collections</span><strong>{money(item.summary.collections)}</strong></div>
                    <div><span>{item.fileName}</span><strong>{item.summary.overallSalesQty.toLocaleString("en-IN")} bottles</strong></div>
                  </div>
                ))}
              </div>
            </>
          )}

          {active === "Daily Comparison" && (
            <>
              <div className="panel kb-module">
                <div className="panel-heading">
                  <div>
                    <h3>Daily Sales Reconciliation</h3>
                    <p>Manual Sales vs imported Trip Sheet · {month}</p>
                  </div>
                  <BarChart3 />
                </div>
                <p className="kb-muted">
                  Records are matched using date and shop name. Shop names are compared without case or extra spaces.
                  Check spelling differences manually.
                </p>
              </div>

              <div className="metrics-grid">
                <div className="metric-card">
                  <div className="metric-top"><span>Manual Sales</span><ShoppingCart/></div>
                  <h2>{money(comparisonManualSales)}</h2>
                  <p>{comparisonManualQty.toLocaleString("en-IN")} bottles</p>
                </div>
                <div className="metric-card">
                  <div className="metric-top"><span>Trip Sheet Sales</span><FileText/></div>
                  <h2>{money(comparisonTripSales)}</h2>
                  <p>{comparisonTripQty.toLocaleString("en-IN")} bottles</p>
                </div>
                <div className="metric-card">
                  <div className="metric-top"><span>Sales Difference</span><BarChart3/></div>
                  <h2 className={
                    Math.abs(comparisonManualSales - comparisonTripSales) > 0.01
                      ? "kb-negative" : ""
                  }>{money(comparisonManualSales - comparisonTripSales)}</h2>
                  <p>Manual minus Trip Sheet</p>
                </div>
                <div className="metric-card">
                  <div className="metric-top"><span>Matched Shops</span><Users/></div>
                  <h2>{comparisonMatched}</h2>
                  <p>{comparisonIssues} records need checking</p>
                </div>
              </div>

              <div className="panel kb-module">
                <h3>Collections – Separate Summary</h3>
                <div className="finance-list">
                  <div>
                    <span>Trip Sheet Collections</span>
                    <strong>{money(tripSheetCollectionsTotal)}</strong>
                  </div>
                  <div>
                    <span>Imported Trip Sheets</span>
                    <strong>{monthTripSheets.length}</strong>
                  </div>
                  <div>
                    <span>Outlet Rows</span>
                    <strong>{tripSheetOutletTotal.toLocaleString("en-IN")}</strong>
                  </div>
                </div>
                <p className="kb-muted">
                  Collections are displayed separately and are not added to Sales revenue.
                </p>
              </div>

              <div className="panel kb-module">
                <h3>Shop-wise Comparison</h3>
                <p className="kb-muted">
                  Difference = Manual Sales minus Trip Sheet Sales. Quantity is compared separately.
                </p>
                {comparisonRows.length === 0 ? (
                  <div className="kb-empty">
                    No manual Sales or Trip Sheet rows found for {month}.
                    Select the correct report month and check both records.
                  </div>
                ) : (
                  <div className="kb-table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>Date</th>
                          <th>Shop</th>
                          <th>Manual Sales</th>
                          <th>Trip Sheet Sales</th>
                          <th>Difference</th>
                          <th>Manual Qty</th>
                          <th>Trip Qty</th>
                          <th>Qty Difference</th>
                          <th>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {comparisonRows.map(row => (
                          <tr key={row.key}>
                            <td>{row.date}</td>
                            <td>{row.shop || "Unnamed Shop"}</td>
                            <td>{money(row.manualSales)}</td>
                            <td>{money(row.tripSales)}</td>
                            <td className={Math.abs(row.salesDifference) > 0.01 ? "kb-negative" : ""}>
                              {money(row.salesDifference)}
                            </td>
                            <td>{row.manualQty.toLocaleString("en-IN")}</td>
                            <td>{row.tripQty.toLocaleString("en-IN")}</td>
                            <td className={row.qtyDifference !== 0 ? "kb-negative" : ""}>
                              {row.qtyDifference.toLocaleString("en-IN")}
                            </td>
                            <td>
                              <span className={
                                row.status === "Matched" ? "kb-match-status" : "kb-diff-status"
                              }>{row.status}</span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <div className="panel kb-module">
                <h3>How to use</h3>
                <ol>
                  <li>Enter daily shop-wise sales in the Sales section.</li>
                  <li>Import that day's Route Report in Trip Sheet Import.</li>
                  <li>Open Daily Comparison and select the same month.</li>
                  <li>Check Difference and Missing records before closing the day.</li>
                </ol>
                <p className="kb-muted">
                  This comparison does not modify or create Sales entries. It only reads the saved records.
                </p>
              </div>
            </>
          )}

          {active === "Settings" && (
            <>
              <div className="panel module-placeholder">
                <Settings/>
                <h2>Company Share Settings</h2>
                <p>Current company share: {safeShareRate}%</p>
                <label className="kb-share-input">
                  Company Share Percentage
                  <input type="number" min="0" max="100" value={shareRate} onChange={e => setShareRate(e.target.value)}/>
                </label>
                <p>Set this according to your actual franchise agreement.</p>
              </div>

              <div className="panel kb-module">
                <h3>Data Backup & Restore</h3>
                <p className="kb-muted">Download a backup of your saved business records. Keep the JSON file somewhere safe.</p>
                <button className="primary-button" onClick={downloadFullBackup}>
                  <Download size={16}/> Download Full Backup
                </button>

                <div style={{marginTop: "20px"}}>
                  <label className="kb-wide">
                    Restore from Backup File
                    <input type="file" accept=".json,application/json" onChange={restoreFullBackup}/>
                  </label>
                  <p className="kb-muted">Restoring replaces the current records in this browser with the records in the selected backup.</p>
                </div>
              </div>
            </>
          )}

          <footer>
            KANDHAN BEVERAGES · Business Management System
            <span>Local browser storage · Export backups regularly</span>
          </footer>
        </section>
      </main>
    </div>
  );
}

function PnlRow({ label, value, strong = false }) {
  return (
    <div className={`kb-pnl-row ${strong ? "kb-strong" : ""}`}>
      <span>{label}</span>
      <b className={value < 0 ? "kb-negative" : ""}>
        {value < 0 ? "− " : ""}{money(Math.abs(value))}
      </b>
    </div>
  );
}

export default App;

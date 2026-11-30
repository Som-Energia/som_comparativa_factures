import { useEffect, useRef, useState } from "react"

import logoUrl from "@somenergia/brand/logos/logo.svg"

import EmailComposer from "./EmailComposer"
import {
  extractionSummary,
  optionalCostFields,
  optionalCostIssueFields,
  optionalIdentityFields,
  optionalIdentityIssueFields,
} from "./extractionFeedback.js"

const apiBaseUrl = "/api"
const appVersion = __APP_VERSION__

const initialForm = {
  cups: "",
  titular: "",
  billing_days: "",
  competitor_invoice_amount: "",
  competitor_energy_eur: "",
  competitor_power_eur: "",
  locale: "ca",
  audience: "individual",
  template_version: "",
  energy_by_periods: {
    P1: "",
    P2: "",
    P3: "",
  },
  contracted_power_kw_by_periods: {
    P1: "",
    P2: "",
  },
  self_consumption_surplus_kwh: 0,
  meter_rental_eur: "",
  vat_rate_percent: "21",
  electric_tax_rate_percent: "",
}

const reviewableFormFields = new Set([
  "billing_days",
  "competitor_invoice_amount",
  "meter_rental_eur",
  "vat_rate_percent",
  "electric_tax_rate_percent",
  "self_consumption_surplus_kwh",
  "energy_by_periods",
  "energy_by_periods.P1",
  "energy_by_periods.P2",
  "energy_by_periods.P3",
  "contracted_power_kw_by_periods.P1",
  "contracted_power_kw_by_periods.P2",
])

const extractionOnlyFieldLabels = {
  retailer: "comercialitzadora",
  vat_amount: "import de l'IVA",
  electricity_tax: "impost elèctric",
  "contracted_power_kw_by_periods.P3": "potència contractada P3",
}

const initialTemplateFiles = {
  content: "",
  theme: "",
  assets: "",
}

function App() {
  const [screen, setScreen] = useState("compare")
  const [menuOpen, setMenuOpen] = useState(false)
  const menuToggleRef = useRef(null)

  useEffect(() => {
    if (!menuOpen) return

    function handleEscape(event) {
      if (event.key === "Escape") {
        setMenuOpen(false)
        menuToggleRef.current?.focus()
      }
    }

    document.addEventListener("keydown", handleEscape)
    return () => document.removeEventListener("keydown", handleEscape)
  }, [menuOpen])

  function navigate(nextScreen) {
    setScreen(nextScreen)
    setMenuOpen(false)
  }

  return (
    <>
      <header className="admin-header">
        <div className="admin-header-inner">
          <div className="admin-brand">
            <img src={logoUrl} alt="Som Energia" width="57" height="35" />
            <h1 className="admin-title">Simulació de factura</h1>
            <data className="admin-version" value={appVersion}>
              {appVersion.startsWith("v") ? appVersion : `v${appVersion}`}
            </data>
          </div>
          <button
            ref={menuToggleRef}
            type="button"
            className="admin-menu-toggle"
            aria-label={
              menuOpen
                ? "Tanca el menú de navegació"
                : "Obre el menú de navegació"
            }
            aria-expanded={menuOpen}
            aria-controls="admin-navigation"
            onClick={() => setMenuOpen((open) => !open)}>
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              aria-hidden="true">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d={
                  menuOpen
                    ? "M6 18 18 6M6 6l12 12"
                    : "M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25h16.5"
                }
              />
            </svg>
          </button>
          <nav
            id="admin-navigation"
            className="admin-nav"
            aria-label="Navegació principal"
            data-open={menuOpen}>
            <button
              type="button"
              aria-current={screen === "compare" ? "page" : undefined}
              onClick={() => navigate("compare")}>
              Comparativa
            </button>
            <button
              type="button"
              aria-current={screen === "pricing" ? "page" : undefined}
              onClick={() => navigate("pricing")}>
              Preus
            </button>
            <button
              type="button"
              aria-current={screen === "templates" ? "page" : undefined}
              onClick={() => navigate("templates")}>
              Editor de plantilles
            </button>
          </nav>
        </div>
      </header>

      <main className="page-shell">
        <div hidden={screen !== "compare"}>
          <CompareScreen />
        </div>
        {screen === "templates" && <TemplateEditorScreen />}
        {screen === "pricing" && <PricingScreen />}
      </main>
    </>
  )
}

function CompareScreen() {
  const [form, setForm] = useState(initialForm)
  const [inputMode, setInputMode] = useState("form")
  const [rawJson, setRawJson] = useState("")
  const [errors, setErrors] = useState({})
  const [preview, setPreview] = useState(null)
  const [loadingPreview, setLoadingPreview] = useState(false)
  const [downloading, setDownloading] = useState(false)
  const [retailer, setRetailer] = useState("")
  const [calculatedPayload, setCalculatedPayload] = useState("")
  const [calculationId, setCalculationId] = useState(0)
  const [extractingInvoice, setExtractingInvoice] = useState(false)
  const [extractionIssues, setExtractionIssues] = useState([])
  const [extractedFileName, setExtractedFileName] = useState("")
  const [optionalCostsOpen, setOptionalCostsOpen] = useState(false)

  useEffect(() => {
    if (errors.competitor_energy_eur || errors.competitor_power_eur) {
      setOptionalCostsOpen(true)
    }
  }, [errors])

  useEffect(() => {
    let cancelled = false

    async function loadComparisonInputDefaults() {
      const response = await fetch(`${apiBaseUrl}/comparison-input-defaults`)
      if (!response.ok || cancelled) {
        return
      }

      const defaults = await response.json()
      setForm((current) => ({
        ...current,
        electric_tax_rate_percent:
          current.electric_tax_rate_percent === ""
            ? String(defaults.electric_tax_rate_percent)
            : current.electric_tax_rate_percent,
      }))
    }

    loadComparisonInputDefaults()

    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    let cancelled = false

    async function loadPublishedTemplateVersion() {
      const response = await fetch(
        `${apiBaseUrl}/templates/comparison/publication`,
      )
      if (!response.ok || cancelled) {
        return
      }

      const { published_version: publishedVersion } = await response.json()
      if (cancelled) {
        return
      }

      setForm((current) =>
        current.template_version === ""
          ? { ...current, template_version: publishedVersion }
          : current,
      )
    }

    loadPublishedTemplateVersion()

    return () => {
      cancelled = true
    }
  }, [])

  function clearExtractionIssue(field) {
    setExtractionIssues((current) =>
      current.filter((issue) => issue.field !== field),
    )
  }

  function updateField(name, value) {
    clearExtractionIssue(name)
    setForm((current) => ({ ...current, [name]: value }))
  }

  function updatePeriod(period, value) {
    clearExtractionIssue(`energy_by_periods.${period}`)
    setForm((current) => ({
      ...current,
      energy_by_periods: {
        ...current.energy_by_periods,
        [period]: value,
      },
    }))
  }

  function updatePowerPeriod(period, value) {
    clearExtractionIssue(`contracted_power_kw_by_periods.${period}`)
    setForm((current) => ({
      ...current,
      contracted_power_kw_by_periods: {
        ...current.contracted_power_kw_by_periods,
        [period]: value,
      },
    }))
  }

  function numberOrEmpty(value) {
    return value === "" ? "" : Number(value)
  }

  function buildPayload() {
    if (inputMode === "json") {
      try {
        const payload = JSON.parse(rawJson)
        if (!payload || Array.isArray(payload)) {
          throw new Error("El JSON ha de contenir un objecte de comparativa.")
        }
        return { ...payload, locale: form.locale, audience: form.audience }
      } catch (error) {
        if (error instanceof SyntaxError) {
          throw new Error("El JSON no és vàlid.")
        }
        throw error
      }
    }

    const payload = {
      cups: form.cups,
      titular: form.titular,
      billing_days: numberOrEmpty(form.billing_days),
      competitor_invoice_amount: numberOrEmpty(form.competitor_invoice_amount),
      competitor_energy_eur: numberOrEmpty(form.competitor_energy_eur),
      competitor_power_eur: numberOrEmpty(form.competitor_power_eur),
      locale: form.locale,
      audience: form.audience,
      energy_by_periods: {
        P1: numberOrEmpty(form.energy_by_periods.P1),
        P2: numberOrEmpty(form.energy_by_periods.P2),
        P3: numberOrEmpty(form.energy_by_periods.P3),
      },
      contracted_power_kw_by_periods: {
        P1: numberOrEmpty(form.contracted_power_kw_by_periods.P1),
        P2: numberOrEmpty(form.contracted_power_kw_by_periods.P2),
      },
      self_consumption_surplus_kwh: numberOrEmpty(
        form.self_consumption_surplus_kwh,
      ),
      meter_rental_eur: numberOrEmpty(form.meter_rental_eur),
      vat_rate_percent: numberOrEmpty(form.vat_rate_percent),
      electric_tax_rate_percent: numberOrEmpty(form.electric_tax_rate_percent),
    }

    const templateVersion = form.template_version.trim()
    if (templateVersion) {
      payload.template_version = templateVersion
    }

    return payload
  }

  function getPayload() {
    try {
      return buildPayload()
    } catch (error) {
      setErrors({ raw_json: error.message })
      return null
    }
  }

  function changeInputMode(mode) {
    setInputMode(mode)
    setErrors({})
    setPreview(null)
    setRetailer("")
  }

  async function handleInvoiceUpload(event) {
    const file = event.target.files?.[0]
    if (!file) {
      return
    }
    // Permet tornar a triar el mateix fitxer, per exemple després d'un error.
    event.target.value = ""

    setExtractingInvoice(true)
    setErrors({})
    setExtractionIssues([])
    setExtractedFileName("")
    const body = new FormData()
    body.append("pdf", file)

    try {
      const response = await fetch(
        `${apiBaseUrl}/invoices/extract-for-comparison`,
        {
          method: "POST",
          body,
        },
      )
      const isJsonResponse = response.headers
        .get("content-type")
        ?.includes("application/json")
      const data = isJsonResponse ? await response.json() : null

      if (!response.ok) {
        if (response.status === 413) {
          setErrors({ pdf: "El PDF no pot superar els 10 MB." })
        } else {
          setErrors(data?.errors || { pdf: "No s'ha pogut processar el PDF." })
        }
        return
      }

      if (!data?.comparison_input || !data.extraction?.data_quality) {
        setErrors({ pdf: "El servei ha retornat una resposta invàlida." })
        return
      }

      const input = data.comparison_input
      setForm((current) => ({
        ...current,
        cups: input.cups ?? "",
        titular: input.titular ?? "",
        billing_days: input.billing_days ?? "",
        competitor_invoice_amount: input.competitor_invoice_amount ?? "",
        competitor_energy_eur: input.competitor_energy_eur ?? "",
        competitor_power_eur: input.competitor_power_eur ?? "",
        energy_by_periods: {
          P1: input.energy_by_periods.P1 ?? "",
          P2: input.energy_by_periods.P2 ?? "",
          P3: input.energy_by_periods.P3 ?? "",
        },
        contracted_power_kw_by_periods: {
          P1: input.contracted_power_kw_by_periods.P1 ?? "",
          P2: input.contracted_power_kw_by_periods.P2 ?? "",
        },
        self_consumption_surplus_kwh: input.self_consumption_surplus_kwh ?? 0,
        meter_rental_eur: input.meter_rental_eur ?? "",
        vat_rate_percent: input.vat_rate_percent ?? "",
        electric_tax_rate_percent: input.electric_tax_rate_percent ?? "",
      }))
      setExtractionIssues(data.extraction.data_quality.issues)
      setRetailer(data.extraction.retailer || "")
      setExtractedFileName(file.name)
      setOptionalCostsOpen(false)
      setInputMode("form")
      setPreview(null)
    } catch {
      setErrors({ pdf: "No s'ha pogut contactar amb el servei d'extracció." })
    } finally {
      setExtractingInvoice(false)
    }
  }

  async function handlePreview(event) {
    event.preventDefault()
    const payload = getPayload()
    if (!payload) {
      return
    }

    setLoadingPreview(true)
    setErrors({})

    const response = await fetch(`${apiBaseUrl}/compare`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    })

    const data = await response.json()
    setLoadingPreview(false)

    if (!response.ok) {
      setPreview(null)
      setErrors(data.errors || {})
      return
    }

    setPreview(data)
    setCalculatedPayload(JSON.stringify(payload))
    setCalculationId((current) => current + 1)
  }

  async function handleDownload() {
    const payload = getPayload()
    if (!payload) {
      return
    }

    setDownloading(true)
    setErrors({})

    const response = await fetch(`${apiBaseUrl}/reports/comparison.pdf`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    })

    setDownloading(false)

    if (!response.ok) {
      const data = await response.json()
      setErrors(data.errors || {})
      return
    }

    const blob = await response.blob()
    const url = URL.createObjectURL(blob)
    const link = document.createElement("a")
    link.href = url
    link.download =
      payload.locale === "ca"
        ? "Simulacio_factura.pdf"
        : "Simulacion_factura.pdf"
    link.click()
    URL.revokeObjectURL(url)
  }

  let reportIsCurrent = false
  try {
    reportIsCurrent = calculatedPayload === JSON.stringify(buildPayload())
  } catch {
    // Un JSON en curs d'edició encara no correspon a un resultat calculat.
  }

  const formIssueFields = new Set(
    extractionIssues
      .map((issue) => issue.field)
      .filter((field) => reviewableFormFields.has(field)),
  )
  const optionalIssueFields = optionalCostIssueFields(extractionIssues, form)
  const identityIssueFields = optionalIdentityIssueFields(
    extractionIssues,
    form,
  )
  const extractionOnlyIssues = extractionIssues.filter(
    (issue) =>
      !reviewableFormFields.has(issue.field) &&
      !optionalCostFields.has(issue.field) &&
      !optionalIdentityFields.has(issue.field),
  )

  return (
    <div className="layout">
      <div className="compare-column">
        <section className="form-card invoice-upload">
          <div className="section-heading-row">
            <h2>Carregar factura PDF</h2>
          </div>
          <p className="section-copy">
            Opcional. Les dades extretes ompliran el formulari i podreu
            revisar-les abans de calcular.
          </p>
          <label>
            Factura PDF
            <input
              type="file"
              accept="application/pdf,.pdf"
              onChange={handleInvoiceUpload}
              disabled={extractingInvoice}
            />
            <FieldError error={errors.pdf} />
          </label>
          {extractingInvoice && (
            <p className="field-help">Extraient dades de la factura...</p>
          )}
          {extractedFileName && (
            <p className="status-message" role="status">
              {extractionSummary(
                extractedFileName,
                formIssueFields.size,
                optionalIssueFields.size,
                identityIssueFields.size,
              )}
            </p>
          )}
          {extractionOnlyIssues.length > 0 && (
            <p className="field-help">
              No s'ha pogut extreure, però no afecta el càlcul:
              {extractionOnlyIssues
                .map(
                  (issue) =>
                    extractionOnlyFieldLabels[issue.field] ?? issue.field,
                )
                .join(", ")}
              .
            </p>
          )}
        </section>

        <form className="form-card" onSubmit={handlePreview} autoComplete="on">
          <div className="section-heading-row">
            <h2>Dades de la comparativa</h2>
            <div
              className="input-mode-switcher"
              role="group"
              aria-label="Mode d'entrada">
              <button
                type="button"
                className={inputMode === "form" ? "" : "tertiary"}
                onClick={() => changeInputMode("form")}>
                Formulari
              </button>
              <button
                type="button"
                className={inputMode === "json" ? "" : "tertiary"}
                onClick={() => changeInputMode("json")}>
                JSON
              </button>
            </div>
          </div>

          {inputMode === "form" ? (
            <>
              <p className="section-copy">
                Ompliu les dades a mà o reviseu les extretes de la factura.
              </p>
              <section className="form-section">
                <h3>Titular i contracte</h3>
                <div className="two-column-grid">
                  <label>
                    Titular (opcional)
                    <input
                      name="titular"
                      autoComplete="name"
                      value={form.titular}
                      onChange={(event) =>
                        updateField("titular", event.target.value)
                      }
                    />
                    <FieldError error={errors.titular} />
                    {identityIssueFields.has("titular") && (
                      <span className="field-help">
                        Titular no extret. Podeu deixar-lo en blanc.
                      </span>
                    )}
                  </label>
                  <label>
                    CUPS (opcional)
                    <input
                      name="cups"
                      autoComplete="on"
                      value={form.cups}
                      onChange={(event) =>
                        updateField("cups", event.target.value)
                      }
                    />
                    <FieldError error={errors.cups} />
                    {identityIssueFields.has("cups") && (
                      <span className="field-help">
                        CUPS no extret o no validat. Podeu deixar-lo en blanc.
                      </span>
                    )}
                  </label>
                </div>
              </section>

              <section className="form-section">
                <h3>Dades de la factura</h3>
                <div className="two-column-grid">
                  <label>
                    Import total de la factura — companyia actual (€)
                    <input
                      type="number"
                      name="competitor_invoice_amount"
                      autoComplete="on"
                      min="0"
                      step="0.01"
                      value={form.competitor_invoice_amount}
                      onChange={(event) =>
                        updateField(
                          "competitor_invoice_amount",
                          event.target.value,
                        )
                      }
                    />
                    <FieldError error={errors.competitor_invoice_amount} />
                    <FieldIssue
                      issues={extractionIssues}
                      field="competitor_invoice_amount"
                    />
                  </label>
                  <label>
                    Dies d'energia facturada
                    <input
                      type="number"
                      name="billing_days"
                      autoComplete="on"
                      min="1"
                      value={form.billing_days}
                      onChange={(event) =>
                        updateField("billing_days", event.target.value)
                      }
                    />
                    <FieldError error={errors.billing_days} />
                    <FieldIssue
                      issues={extractionIssues}
                      field="billing_days"
                    />
                  </label>
                </div>

                <div className="three-column-grid">
                  <label>
                    Lloguer del comptador (EUR)
                    <input
                      type="number"
                      name="meter_rental_eur"
                      autoComplete="on"
                      min="0"
                      step="0.01"
                      value={form.meter_rental_eur}
                      onChange={(event) =>
                        updateField("meter_rental_eur", event.target.value)
                      }
                    />
                    <FieldError error={errors.meter_rental_eur} />
                    <FieldIssue
                      issues={extractionIssues}
                      field="meter_rental_eur"
                    />
                  </label>
                  <label>
                    IVA (%)
                    <input
                      type="number"
                      name="vat_rate_percent"
                      autoComplete="on"
                      min="0"
                      max="100"
                      step="0.01"
                      value={form.vat_rate_percent}
                      onChange={(event) =>
                        updateField("vat_rate_percent", event.target.value)
                      }
                    />
                    <FieldError error={errors.vat_rate_percent} />
                    <FieldIssue
                      issues={extractionIssues}
                      field="vat_rate_percent"
                    />
                  </label>
                  <label>
                    IESE (%)
                    <input
                      type="number"
                      name="electric_tax_rate_percent"
                      autoComplete="on"
                      min="0"
                      max="100"
                      step="0.00000001"
                      value={form.electric_tax_rate_percent}
                      onChange={(event) =>
                        updateField(
                          "electric_tax_rate_percent",
                          event.target.value,
                        )
                      }
                    />
                    <FieldError error={errors.electric_tax_rate_percent} />
                    <FieldIssue
                      issues={extractionIssues}
                      field="electric_tax_rate_percent"
                    />
                  </label>
                </div>
              </section>

              <section className="form-section">
                <h3>Potència contractada</h3>
                <div className="two-column-grid">
                  {["P1", "P2"].map((period) => (
                    <label key={period}>
                      Potència contractada {period} (kW)
                      <input
                        type="number"
                        name={`contracted_power_kw_${period}`}
                        autoComplete="on"
                        min="0"
                        step="0.01"
                        value={form.contracted_power_kw_by_periods[period]}
                        onChange={(event) =>
                          updatePowerPeriod(period, event.target.value)
                        }
                      />
                      <FieldError
                        error={
                          errors[`contracted_power_kw_by_periods.${period}`]
                        }
                      />
                      <FieldIssue
                        issues={extractionIssues}
                        field={`contracted_power_kw_by_periods.${period}`}
                      />
                    </label>
                  ))}
                </div>
              </section>

              <section className="form-section">
                <h3>Energia</h3>
                {extractionIssues
                  .filter((issue) => issue.field === "energy_by_periods")
                  .map((issue) => (
                    <p key={issue.code} className="field-issue" role="status">
                      {issue.code === "estimated_consumption"
                        ? "El consum indicat a la factura és estimat"
                        : issue.message}
                    </p>
                  ))}
                <div className="period-grid">
                  {["P1", "P2", "P3"].map((period) => (
                    <label key={period}>
                      {period} (kWh)
                      <input
                        type="number"
                        name={`energy_kwh_${period}`}
                        autoComplete="on"
                        min="0"
                        step="0.001"
                        value={form.energy_by_periods[period]}
                        onChange={(event) =>
                          updatePeriod(period, event.target.value)
                        }
                      />
                      <FieldError
                        error={errors[`energy_by_periods.${period}`]}
                      />
                      <FieldIssue
                        issues={extractionIssues}
                        field={`energy_by_periods.${period}`}
                      />
                    </label>
                  ))}
                </div>
                <label>
                  Excedents d'autoconsum (kWh)
                  <input
                    type="number"
                    name="self_consumption_surplus_kwh"
                    autoComplete="on"
                    min="0"
                    step="0.001"
                    value={form.self_consumption_surplus_kwh}
                    onChange={(event) =>
                      updateField(
                        "self_consumption_surplus_kwh",
                        event.target.value,
                      )
                    }
                    onBlur={(event) => {
                      if (event.target.value === "") {
                        updateField("self_consumption_surplus_kwh", 0)
                      }
                    }}
                  />
                  <FieldError error={errors.self_consumption_surplus_kwh} />
                  <FieldIssue
                    issues={extractionIssues}
                    field="self_consumption_surplus_kwh"
                  />
                </label>
              </section>

              <details
                className="form-section optional-cost-section"
                open={optionalCostsOpen}
                onToggle={(event) =>
                  setOptionalCostsOpen(event.currentTarget.open)
                }
                onInvalidCapture={() => setOptionalCostsOpen(true)}>
                <summary>
                  Imports opcionals per al correu{" "}
                  <span className="optional-cost-caption">
                    · No afecten la simulació
                  </span>
                </summary>
                <p id="optional-cost-help" className="field-help">
                  Imports de la companyia actual, abans d’impostos i amb
                  descomptes. Podeu deixar-los en blanc.
                </p>
                <div className="two-column-grid">
                  {[
                    ["competitor_energy_eur", "Import del consum (€)"],
                    ["competitor_power_eur", "Import de la potència (€)"],
                  ].map(([field, label]) => (
                    <label key={field}>
                      {label}
                      <input
                        type="number"
                        name={field}
                        aria-describedby={`optional-cost-help${optionalIssueFields.has(field) ? ` ${field}-help` : ""}`}
                        min="0"
                        step="0.01"
                        value={form[field]}
                        onChange={(event) =>
                          updateField(field, event.target.value)
                        }
                      />
                      <FieldError error={errors[field]} />
                      {optionalIssueFields.has(field) && (
                        <span id={`${field}-help`} className="field-help">
                          Import no extret. Podeu deixar-lo en blanc.
                        </span>
                      )}
                    </label>
                  ))}
                </div>
                <details className="optional-cost-guidance">
                  <summary>Com identificar aquests imports?</summary>
                  <p className="field-help">
                    Han de correspondre al mateix període de la factura i
                    serveixen per suggerir el motiu del correu. El consum no ha
                    d’incloure compensació d’excedents ni serveis addicionals o
                    d’ajust facturats separadament.
                  </p>
                </details>
              </details>
            </>
          ) : (
            <section className="form-section">
              <h3>Entrada JSON</h3>
              <p className="section-copy">
                Enganxeu el payload de comparativa. Aquest serà el punt
                d’entrada per a una futura extracció de PDF a JSON.
              </p>
              <label>
                JSON de la factura
                <textarea
                  className="json-input"
                  name="raw_json"
                  autoComplete="off"
                  spellCheck="false"
                  value={rawJson}
                  onChange={(event) => setRawJson(event.target.value)}
                  placeholder={
                    '{\n  "cups": "ES0210002100000000RN0F",\n  "titular": "Persona Persona"\n}'
                  }
                />
                <FieldError error={errors.raw_json} />
              </label>
            </section>
          )}

          <section className="form-section">
            <h2>Opcions del PDF</h2>
            <p className="section-copy">
              Trieu el destinatari, l’idioma i la versió de plantilla del
              document abans de descarregar-lo.
            </p>
            <div className="three-column-grid">
              <label>
                Tipus de PDF
                <select
                  value={form.audience}
                  onChange={(event) =>
                    updateField("audience", event.target.value)
                  }>
                  <option value="individual">Persona física</option>
                  <option value="business">Empresa o entitat</option>
                </select>
                <FieldError error={errors.audience} />
              </label>
              <label>
                Idioma del PDF
                <select
                  value={form.locale}
                  onChange={(event) =>
                    updateField("locale", event.target.value)
                  }>
                  <option value="ca">Català</option>
                  <option value="es">Castellà</option>
                </select>
                <FieldError error={errors.locale} />
              </label>
              <label>
                Versió de plantilla (opcional)
                <input
                  value={form.template_version}
                  onChange={(event) =>
                    updateField("template_version", event.target.value)
                  }
                  placeholder="Versió publicada"
                />
                <small className="field-help">
                  Es carrega la versió publicada i la podeu canviar si cal.
                </small>
                <FieldError error={errors.template_version} />
              </label>
            </div>
            <small className="field-help">
              Aquestes opcions afecten el document, no els imports de la
              comparativa.
            </small>
          </section>

          <div className="actions">
            <button
              type="submit"
              disabled={loadingPreview || extractingInvoice}>
              {loadingPreview ? "Calculant..." : "Veure resum"}
            </button>
            <button
              type="button"
              className="secondary"
              disabled={
                !preview ||
                !reportIsCurrent ||
                downloading ||
                loadingPreview ||
                extractingInvoice
              }
              onClick={handleDownload}>
              {downloading ? "Generant PDF..." : "Descarregar PDF"}
            </button>
            <button
              type="button"
              className="secondary"
              disabled={!preview}
              onClick={() => {
                const heading = document.getElementById("email-heading")
                heading?.focus({ preventScroll: true })
                heading?.scrollIntoView({
                  behavior: window.matchMedia(
                    "(prefers-reduced-motion: reduce)",
                  ).matches
                    ? "auto"
                    : "smooth",
                  block: "start",
                })
              }}>
              Preparar correu
            </button>
          </div>
        </form>
      </div>

      <aside className="summary-card">
        <h2>Resum</h2>
        {!preview && (
          <p className="placeholder">
            Ompliu el formulari i premeu "Veure resum".
          </p>
        )}

        {preview && (
          <>
            <div className="summary-grid">
              <SummaryItem
                label="Import total actual"
                value={formatEuro(preview.comparison.competitor_total)}
              />
              <SummaryItem
                label="Import total amb Som Energia"
                value={formatEuro(preview.comparison.som_total)}
                tone={
                  preview.comparison.savings > 0
                    ? "better"
                    : preview.comparison.savings < 0
                      ? "higher"
                      : "equal"
                }
              />
              <SummaryItem
                label={preview.comparison.savings_label}
                value={formatEuro(preview.comparison.savings)}
              />
            </div>

            <section className="mini-section">
              <h3>Dades</h3>
              {preview.customer.titular && (
                <p>
                  <strong>Titular:</strong> {preview.customer.titular}
                </p>
              )}
              {preview.customer.cups && (
                <p>
                  <strong>CUPS:</strong> {preview.customer.cups}
                </p>
              )}
              <p>
                <strong>Dies:</strong> {preview.input.billing_days}
              </p>
              <p>
                <strong>Flux Solar:</strong>{" "}
                {formatKwh(preview.breakdown.flux_solar_kwh)}
              </p>
              {preview.breakdown.flux_solar_kwh > 0 && (
                <p className="field-help">
                  Disponible com a descompte en factures posteriors.
                </p>
              )}
            </section>

            <section className="mini-section">
              <h3>Detall de Som Energia</h3>
              <ul className="totals-list">
                {preview.breakdown.totals.map((item) => (
                  <li
                    key={item.label}
                    className={item.is_total ? "total-row" : ""}>
                    <span>{item.label}</span>
                    <strong>{formatEuro(item.amount)}</strong>
                  </li>
                ))}
              </ul>
            </section>
          </>
        )}
      </aside>
      {preview && (
        <EmailComposer
          key={`${calculationId}-${form.locale}`}
          report={preview}
          retailer={retailer}
          locale={form.locale}
          stale={!reportIsCurrent || loadingPreview || extractingInvoice}
        />
      )}
    </div>
  )
}

function PricingScreen() {
  const [pricing, setPricing] = useState(null)
  const [error, setError] = useState("")

  useEffect(() => {
    let cancelled = false

    async function loadPricing() {
      try {
        const response = await fetch(`${apiBaseUrl}/pricing`)
        if (!response.ok) {
          throw new Error()
        }

        const data = await response.json()
        if (!cancelled) {
          setPricing(data)
        }
      } catch {
        if (!cancelled) {
          setError("No s’han pogut carregar els preus.")
        }
      }
    }

    loadPricing()

    return () => {
      cancelled = true
    }
  }, [])

  return (
    <section className="pricing-card">
      <div className="section-heading-row">
        <div>
          <p className="eyebrow">Configuració activa</p>
          <h2>Preus utilitzats per a la comparativa</h2>
        </div>
        {pricing && (
          <span className="published-pill">
            Vigents des de {pricing.effective_date}
          </span>
        )}
      </div>
      <p className="section-copy">
        Aquests són els preus de tarifa que s’apliquen als càlculs de la
        comparativa.
      </p>

      {error && <p className="field-error">{error}</p>}
      {!pricing && !error && <p className="placeholder">Carregant preus...</p>}

      {pricing && (
        <div className="pricing-content">
          <dl className="pricing-summary">
            <div>
              <dt>Tarifa</dt>
              <dd>{pricing.tariff_name}</dd>
            </div>
          </dl>

          <PricingSection
            title="Energia"
            unit="EUR/kWh"
            prices={pricing.energy_prices_eur_per_kwh}
          />
          <PricingSection
            title="Potència contractada"
            unit="EUR/kW/dia"
            prices={pricing.contracted_power_prices_eur_per_kw_day}
          />
          <PricingSection
            title="Serveis d’ajust"
            unit="EUR/kWh"
            prices={pricing.adjustment_service_prices_eur_per_kwh}
          />
          <p className="field-help">
            {pricing.adjustment_service_price_date
              ? `Data dels preus mitjans de l’ERP: ${pricing.adjustment_service_price_date}`
              : "Preus de la configuració anterior, pendents de la primera sincronització amb l’ERP."}
          </p>

          <section className="pricing-section">
            <h3>Altres conceptes</h3>
            <dl className="pricing-list">
              <PricingItem
                label="Compensació d’excedents"
                value={pricing.self_consumption_surplus_price_eur_per_kwh}
                unit="EUR/kWh"
              />
              <PricingItem
                label="Bo social"
                value={pricing.social_bonus_eur_per_day}
                unit="EUR/dia"
              />
            </dl>
          </section>
        </div>
      )}
    </section>
  )
}

function PricingSection({ title, unit, prices }) {
  return (
    <section className="pricing-section">
      <h3>{title}</h3>
      <dl className="pricing-list">
        {Object.entries(prices).map(([period, value]) => (
          <PricingItem key={period} label={period} value={value} unit={unit} />
        ))}
      </dl>
    </section>
  )
}

function PricingItem({ label, value, unit }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>
        {formatPricingValue(value)} {unit}
      </dd>
    </div>
  )
}

function TemplateEditorScreen() {
  const [versions, setVersions] = useState([])
  const [publishedVersion, setPublishedVersion] = useState("")
  const [selectedVersion, setSelectedVersion] = useState("")
  const [files, setFiles] = useState(initialTemplateFiles)
  const [activeFile, setActiveFile] = useState("content")
  const [previewHtml, setPreviewHtml] = useState("")
  const [previewError, setPreviewError] = useState("")
  const [editorErrors, setEditorErrors] = useState({})
  const [versionMessage, setVersionMessage] = useState("")
  const [newVersion, setNewVersion] = useState("")
  const [loadingVersions, setLoadingVersions] = useState(true)
  const [loadingVersionDetail, setLoadingVersionDetail] = useState(false)
  const [creatingVersion, setCreatingVersion] = useState(false)
  const [savingVersion, setSavingVersion] = useState(false)
  const [publishingAction, setPublishingAction] = useState("")

  useEffect(() => {
    loadVersions()
  }, [])

  useEffect(() => {
    if (!selectedVersion) {
      return
    }

    loadVersionDetail(selectedVersion)
  }, [selectedVersion])

  useEffect(() => {
    if (
      !selectedVersion ||
      loadingVersionDetail ||
      !files.content ||
      !files.theme ||
      !files.assets
    ) {
      return
    }

    const timeoutId = window.setTimeout(async () => {
      const response = await fetch(
        `${apiBaseUrl}/templates/comparison/versions/${selectedVersion}/preview`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ files }),
        },
      )
      const data = await response.json()

      if (!response.ok) {
        setPreviewHtml("")
        setPreviewError(
          data.errors?.template_version ||
            "No s'ha pogut renderitzar el preview.",
        )
        return
      }

      setPreviewError("")
      setPreviewHtml(data.html)
    }, 450)

    return () => window.clearTimeout(timeoutId)
  }, [selectedVersion, files, loadingVersionDetail])

  async function loadVersions(preferredVersion) {
    setLoadingVersions(true)
    const response = await fetch(`${apiBaseUrl}/templates/comparison/versions`)
    const data = await response.json()
    setLoadingVersions(false)

    if (!response.ok) {
      setEditorErrors(data.errors || {})
      return
    }

    setVersions(data.versions)
    setPublishedVersion(data.published_version)
    const resolvedVersion = resolvePreferredVersion(
      data.versions,
      preferredVersion || selectedVersion,
    )
    setSelectedVersion(resolvedVersion)
  }

  function resolvePreferredVersion(versionList, preferredVersion) {
    if (
      preferredVersion &&
      versionList.some((item) => item.version === preferredVersion)
    ) {
      return preferredVersion
    }

    const draft = versionList.find((item) => item.status === "draft")
    return draft?.version || versionList[0]?.version || ""
  }

  async function loadVersionDetail(version) {
    setLoadingVersionDetail(true)
    setVersionMessage("")
    const response = await fetch(
      `${apiBaseUrl}/templates/comparison/versions/${version}`,
    )
    const data = await response.json()
    setLoadingVersionDetail(false)

    if (!response.ok) {
      setEditorErrors(data.errors || {})
      return
    }

    setEditorErrors(
      data.validation_error ? { template_version: data.validation_error } : {},
    )
    setFiles(data.files)
  }

  function updateFileContent(fileKey, value) {
    setFiles((current) => ({ ...current, [fileKey]: value }))
    setEditorErrors({})
    setVersionMessage("")
  }

  async function handleCreateVersion() {
    if (!selectedVersion || !newVersion.trim()) {
      setEditorErrors({ target_version: "Cal indicar una nova versió." })
      return
    }

    setCreatingVersion(true)
    setVersionMessage("")
    const response = await fetch(
      `${apiBaseUrl}/templates/comparison/versions`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          source_version: selectedVersion,
          target_version: newVersion.trim(),
        }),
      },
    )
    const data = await response.json()
    setCreatingVersion(false)

    if (!response.ok) {
      setEditorErrors(data.errors || {})
      return
    }

    setEditorErrors({})
    setVersionMessage(
      `S'ha creat la versió ${data.version} a partir de ${selectedVersion}.`,
    )
    setNewVersion("")
    await loadVersions(data.version)
  }

  async function handleSaveVersion() {
    setSavingVersion(true)
    setVersionMessage("")
    const response = await fetch(
      `${apiBaseUrl}/templates/comparison/versions/${selectedVersion}`,
      {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ files }),
      },
    )
    const data = await response.json()
    setSavingVersion(false)

    if (!response.ok) {
      setEditorErrors(data.errors || {})
      return
    }

    setEditorErrors({})
    setFiles(data.files)
    setVersionMessage(`S'ha desat la versió ${selectedVersion}.`)
  }

  async function handlePublicationAction(action) {
    setPublishingAction(action)
    setVersionMessage("")
    const response = await fetch(
      `${apiBaseUrl}/templates/comparison/${action}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ template_version: selectedVersion }),
      },
    )
    const data = await response.json()
    setPublishingAction("")

    if (!response.ok) {
      setEditorErrors(data.errors || {})
      return
    }

    setEditorErrors({})
    setVersionMessage(data.message)
    await loadVersions(selectedVersion)
  }

  const selectedMeta = versions.find((item) => item.version === selectedVersion)
  const isEditable = selectedMeta?.status === "draft"
  const canRollback = selectedMeta?.status === "historical"

  return (
    <section className="editor-layout">
      <div className="editor-panel editor-controls-panel">
        <div className="editor-header-row">
          <div>
            <p className="eyebrow">Editor YAML</p>
            <h2>Versions de plantilla</h2>
          </div>
          <span className="published-pill">
            Publicada: {publishedVersion || "..."}
          </span>
        </div>

        <div className="editor-toolbar">
          <label>
            Versió activa
            <select
              value={selectedVersion}
              onChange={(event) => setSelectedVersion(event.target.value)}
              disabled={loadingVersions}>
              {versions.map((item) => (
                <option key={item.version} value={item.version}>
                  {item.version} · {statusLabel(item.status)}
                </option>
              ))}
            </select>
          </label>
          <div className="status-card">
            <span className={`status-pill ${selectedMeta?.status || ""}`}>
              {statusLabel(selectedMeta?.status)}
            </span>
            <p>
              {selectedMeta?.status === "draft" &&
                "Versió editable. La pots modificar i previsualitzar abans de publicar."}
              {selectedMeta?.status === "published" &&
                "Aquesta versió està en producció i queda bloquejada per evitar canvis directes."}
              {selectedMeta?.status === "historical" &&
                "Versió anterior. Pots fer rollback o clonar-la a una versió nova."}
            </p>
          </div>
        </div>

        <div className="create-version-row">
          <label>
            Nova versió des de {selectedVersion || "..."}
            <input
              value={newVersion}
              onChange={(event) => setNewVersion(event.target.value)}
              placeholder="v2"
            />
          </label>
          <button
            type="button"
            className="secondary"
            disabled={!selectedVersion || creatingVersion}
            onClick={handleCreateVersion}>
            {creatingVersion ? "Creant..." : "Crear versió"}
          </button>
        </div>
        <FieldError
          error={editorErrors.target_version || editorErrors.source_version}
        />

        <div className="editor-tabs">
          {Object.keys(files).map((fileKey) => (
            <button
              key={fileKey}
              type="button"
              className={activeFile === fileKey ? "" : "tertiary"}
              onClick={() => setActiveFile(fileKey)}>
              {fileKey}.yaml
            </button>
          ))}
        </div>

        <textarea
          className="yaml-editor"
          value={files[activeFile]}
          onChange={(event) =>
            updateFileContent(activeFile, event.target.value)
          }
          disabled={loadingVersionDetail || !isEditable}
          spellCheck="false"
        />

        <div className="editor-actions">
          <button
            type="button"
            disabled={!isEditable || savingVersion}
            onClick={handleSaveVersion}>
            {savingVersion ? "Desant..." : "Desar versió"}
          </button>
          <button
            type="button"
            className="secondary"
            disabled={!isEditable || publishingAction !== ""}
            onClick={() => handlePublicationAction("publish")}>
            {publishingAction === "publish" ? "Publicant..." : "Publicar"}
          </button>
          <button
            type="button"
            className="tertiary"
            disabled={!canRollback || publishingAction !== ""}
            onClick={() => handlePublicationAction("rollback")}>
            {publishingAction === "rollback"
              ? "Fent rollback..."
              : "Fer rollback"}
          </button>
        </div>

        <FieldError
          error={
            editorErrors.template_version ||
            editorErrors.files ||
            editorErrors.template_versions
          }
        />
        <StatusMessage message={versionMessage} />
      </div>

      <div className="editor-panel preview-panel">
        <div className="editor-header-row">
          <div>
            <p className="eyebrow">Preview en viu</p>
            <h2>Render HTML</h2>
          </div>
        </div>
        {previewError ? <p className="preview-error">{previewError}</p> : null}
        {!previewError && !previewHtml ? (
          <p className="placeholder">Carregant preview...</p>
        ) : null}
        <iframe
          className="preview-frame"
          title="Template preview"
          srcDoc={previewHtml}
        />
      </div>
    </section>
  )
}

function FieldIssue({ issues, field }) {
  return issues
    .filter((issue) => issue.field === field)
    .map((issue) => (
      <span key={issue.code} className="field-issue">
        <strong>Reviseu aquest camp.</strong> {issue.message}
      </span>
    ))
}

function FieldError({ error }) {
  if (!error) {
    return null
  }

  return <span className="field-error">{error}</span>
}

function StatusMessage({ message }) {
  if (!message) {
    return null
  }

  return <p className="status-message">{message}</p>
}

function SummaryItem({ label, value, tone }) {
  return (
    <div className={`summary-item${tone ? ` summary-item--${tone}` : ""}`}>
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  )
}

function statusLabel(status) {
  if (status === "draft") {
    return "Draft"
  }
  if (status === "published") {
    return "Publicada"
  }
  if (status === "historical") {
    return "Històrica"
  }
  return "Sense estat"
}

function formatEuro(amount) {
  return new Intl.NumberFormat("ca-ES", {
    style: "currency",
    currency: "EUR",
  }).format(amount)
}

function formatKwh(amount) {
  return (
    new Intl.NumberFormat("ca-ES", {
      maximumFractionDigits: 2,
    }).format(amount) + " kWh"
  )
}

function formatPricingValue(value) {
  return new Intl.NumberFormat("ca-ES", {
    maximumFractionDigits: 16,
  }).format(value)
}

export default App

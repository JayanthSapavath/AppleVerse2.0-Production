import React, { useMemo } from "react";

const uniq = (list, key) =>
  Array.from(new Set(list.map(x => key==="ACNO" ? String(x?.[key]||"") : x?.[key]||"").filter(Boolean))).sort();

export default function FilterSidebar({ data, value, onChange, onReset }) {
  const acno      = useMemo(() => uniq(data, "ACNO"), [data]);
  const accession = useMemo(() => uniq(data, "ACCESSION"), [data]);
  const countries = useMemo(() => uniq(data, "E_ORIGIN_COUNTRY"), [data]);
  const provinces = useMemo(() => uniq(data, "E_ORIGIN_PROVINCE"), [data]);
  const cities    = useMemo(() => uniq(data, "E_ORIGIN_CITY"), [data]);
  const pedigrees = useMemo(() => uniq(data, "E_PEDIGREE"), [data]);

  const Field = ({ label, name, options }) => (
    <div className="f-field">
      <div className="f-label">{label}</div>
      <div className="f-select">
        <select value={value[name]} onChange={(e) => onChange({ ...value, [name]: e.target.value })}>
          <option value="">All</option>
          {options.map((opt) => <option key={opt} value={opt}>{opt}</option>)}
        </select>
      </div>
    </div>
  );

  return (
    <div className="filters-card">
      <div className="filters-title-row">
        <h3>Filters</h3>
        <button className="reset" onClick={onReset}>Reset All</button>
      </div>
      <Field label="ACNO"            name="acno"      options={acno} />
      <Field label="ACCESSION"       name="accession" options={accession} />
      <Field label="ORIGIN COUNTRY"  name="country"   options={countries} />
      <Field label="ORIGIN PROVINCE" name="province"  options={provinces} />
      <Field label="ORIGIN CITY"     name="city"      options={cities} />
      <Field label="E PEDIGREE"      name="pedigree"  options={pedigrees} />
    </div>
  );
}

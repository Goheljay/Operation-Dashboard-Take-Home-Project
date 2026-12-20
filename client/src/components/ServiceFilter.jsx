import React from 'react';

export default function ServiceFilter({
  services,
  selectedService,
  onServiceChange,
  fromDate,
  toDate,
  dateRange,
  onFromChange,
  onToChange,
  onResetFilters,
}) {
  const isModified =
    Boolean(selectedService) ||
    (dateRange?.min && fromDate !== dateRange.min) ||
    (dateRange?.max && toDate !== dateRange.max);

  return (
    <section className="filter-bar" aria-label="Filters">
      <div className="filter-group">
        <label htmlFor="service-select">Service</label>
        <select
          id="service-select"
          value={selectedService}
          onChange={(e) => onServiceChange(e.target.value)}
        >
          <option value="">All services</option>
          {services.map((svc) => (
            <option key={svc} value={svc}>
              {svc}
            </option>
          ))}
        </select>
      </div>

      <div className="filter-group">
        <label htmlFor="from-date">Chart from</label>
        <input
          id="from-date"
          type="date"
          value={fromDate}
          min={dateRange?.min || undefined}
          max={toDate || dateRange?.max || undefined}
          onChange={(e) => onFromChange(e.target.value)}
        />
      </div>

      <div className="filter-group">
        <label htmlFor="to-date">Chart to</label>
        <input
          id="to-date"
          type="date"
          value={toDate}
          min={fromDate || dateRange?.min || undefined}
          max={dateRange?.max || undefined}
          onChange={(e) => onToChange(e.target.value)}
        />
      </div>

      {isModified && (
        <button type="button" className="btn-reset" onClick={onResetFilters}>
          Reset filters
        </button>
      )}
    </section>
  );
}

import React, { useEffect, useState } from 'react';
import { fetchData, fetchQuality, fetchSummary } from './api.js';
import AlertBanner from './components/AlertBanner.jsx';
import ErrorChart from './components/ErrorChart.jsx';
import QualityNotes from './components/QualityNotes.jsx';
import ServiceFilter from './components/ServiceFilter.jsx';
import ServiceTable from './components/ServiceTable.jsx';
import SummaryCards from './components/SummaryCards.jsx';
import { formatWindow } from './format.js';

export default function App() {
  const [selectedService, setSelectedService] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  const [summary, setSummary] = useState(null);
  const [dataRows, setDataRows] = useState([]);
  const [dateRange, setDateRange] = useState({ min: '', max: '' });
  const [quality, setQuality] = useState(null);

  const [loadingSummary, setLoadingSummary] = useState(true);
  const [loadingData, setLoadingData] = useState(true);
  const [error, setError] = useState('');

  // Load cleaning notes once on mount.
  useEffect(() => {
    let cancelled = false;
    fetchQuality()
      .then((res) => {
        if (!cancelled) setQuality(res);
      })
      .catch((err) => {
        if (!cancelled) setError(err.message);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Load summary whenever the selected service changes.
  useEffect(() => {
    let cancelled = false;
    setLoadingSummary(true);
    setError('');

    fetchSummary({ service: selectedService })
      .then((res) => {
        if (!cancelled) {
          setSummary(res);
          setLoadingSummary(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err.message);
          setLoadingSummary(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [selectedService]);

  // Load daily rows whenever the service or date range filter changes.
  useEffect(() => {
    let cancelled = false;
    setLoadingData(true);
    setError('');

    fetchData({
      service: selectedService,
      from: fromDate,
      to: toDate,
    })
      .then((res) => {
        if (!cancelled) {
          setDataRows(res.rows);
          if (res.dateRange?.min && res.dateRange?.max) {
            setDateRange(res.dateRange);
          }
          setLoadingData(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err.message);
          setLoadingData(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [selectedService, fromDate, toDate]);

  function handleResetFilters() {
    setSelectedService('');
    setFromDate('');
    setToDate('');
    setSearchQuery('');
  }

  const services = summary?.availableServices ?? [];
  const isInitialLoading = loadingSummary && !summary;

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <h1>Service Operations Dashboard</h1>
          <p className="page-subtitle">
            Daily check-in · Reference period: {formatWindow(dateRange?.min ? { from: dateRange.min, to: dateRange.max } : null)}
            {summary?.windows?.last7?.to ? ` (last 7d: ${formatWindow(summary.windows.last7)})` : ''}
          </p>
        </div>
      </header>

      {error && (
        <div className="error-box" role="alert">
          <strong>Could not load dashboard data:</strong> {error}
        </div>
      )}

      {isInitialLoading ? (
        <div className="loading-state">Loading operations summary…</div>
      ) : summary ? (
        <main className="page-main">
          <AlertBanner services={summary.services} />

          <ServiceFilter
            services={services}
            selectedService={selectedService}
            onServiceChange={setSelectedService}
            fromDate={fromDate || dateRange.min}
            toDate={toDate || dateRange.max}
            dateRange={dateRange}
            onFromChange={setFromDate}
            onToChange={setToDate}
            onResetFilters={handleResetFilters}
          />

          <SummaryCards
            headlines={summary.headlines}
            windows={summary.windows}
            selectedService={selectedService}
          />

          <ServiceTable
            services={summary.services}
            windows={summary.windows}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
          />

          {loadingData && dataRows.length === 0 ? (
            <div className="panel loading-state">Loading daily error chart…</div>
          ) : (
            <ErrorChart
              rows={dataRows}
              selectedService={selectedService}
              worseServices={summary.worstServices}
            />
          )}

          <QualityNotes quality={quality} />
        </main>
      ) : (
        <div className="empty-state">No summary data available.</div>
      )}
    </div>
  );
}

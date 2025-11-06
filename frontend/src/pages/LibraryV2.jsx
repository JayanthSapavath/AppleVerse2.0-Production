import React, { useEffect, useMemo, useRef, useState } from "react";
import FilterSidebar from "../components/FilterSidebar";
import SearchBar from "../components/SearchBar";
import { ChevronDown, Trash2, X } from "lucide-react";
import "../styles/LibraryV2.css";

const API_BASE = process.env.REACT_APP_API_URL || "http://localhost:5001";

export default function LibraryV2() {
  const [apples, setApples] = useState([]);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState("table");   // 'table' | 'pictures'
  const [query, setQuery] = useState("");
  const [filters, setFilters] = useState({
    acno: "", accession: "", country: "", province: "", city: "", pedigree: ""
  });
  
  // Selection state
  const [selectedRecords, setSelectedRecords] = useState(new Set());
  
  // Download dropdown state
  const [showDownloadDropdown, setShowDownloadDropdown] = useState(false);
  const downloadDropdownRef = useRef(null);
  
  // Error message state
  const [errorMessage, setErrorMessage] = useState(null);
  
  // Autocomplete state
  const [showSuggest, setShowSuggest] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const searchBoxRef = useRef(null);
  const inputRef = useRef(null);
  const manuallyClosedRef = useRef(false);
  const allDataRef = useRef([]);
  
  // Helper to get unique record ID (stable, doesn't depend on array index)
  const getRecordId = (record, index) => {
    // Use _id or id if available (most stable)
    if (record._id) return record._id;
    if (record.id) return record.id;
    // Use ACNO + ACCESSION combination (should be unique)
    const acno = record.ACNO ?? record.acno ?? '';
    const accession = record.ACCESSION ?? record.accession ?? '';
    if (acno || accession) {
      return `${acno}_${accession}`;
    }
    // Fallback to index only if no other identifiers exist
    return `record_${index}`;
  };
  
  // Decide suggestion mode based on query: Accession when it looks like "mal..."
  const isAccessionMode = useMemo(() => /^mal/i.test(query.trim()), [query]);
  const suggestionKey = isAccessionMode ? "ACCESSION" : "CULTIVAR_NAME";
  
  // Generate suggestions from local data
  const suggestions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    
    // Build unique list from the chosen key only
    const vals = (allDataRef.current || [])
      .map(a => {
        const val = isAccessionMode ? a.ACCESSION : a.CULTIVAR_NAME;
        return val ? String(val) : "";
      })
      .filter(Boolean);
      
    const seen = new Set();
    const filtered = [];
    for (const v of vals) {
      const lower = v.toLowerCase();
      if (lower.startsWith(q) && !seen.has(lower)) {
        seen.add(lower);
        filtered.push(v);
        if (filtered.length >= 10) break;
      }
    }
    return filtered;
  }, [query, isAccessionMode]);

  // Helper to render a cell with truncation + tooltip
  const renderCell = (value) => {
    const text = value === null || value === undefined ? "" : String(value);
    return (
      <td
        className="av-td"
        data-full-text={text}  // used by CSS ::after
        title={text}           // native tooltip fallback
      >
        {text}
      </td>
    );
  };

  // Function to fetch data
  const fetchData = async (searchTerm = "") => {
    try {
      setLoading(true);
      const url = searchTerm ? `${API_BASE}/api/varieties?search=${encodeURIComponent(searchTerm)}` : `${API_BASE}/api/varieties`;
      console.log("🔍 Fetching data from:", url);
      
      const res = await fetch(url, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
      }).catch(err => {
        // Network error - backend not reachable
        console.error("❌ Network error:", err);
        throw new Error(`Cannot connect to backend server at ${API_BASE}. Please ensure the server is running.`);
      });
      
      console.log("📡 Response status:", res.status, res.statusText);
      
      if (!res.ok) {
        throw new Error(`HTTP error! status: ${res.status} ${res.statusText}`);
      }
      
      const data = await res.json();
      console.log("📦 Data received:", Array.isArray(data) ? data.length : "Not an array", "items");
      
      const normalized = Array.isArray(data) ? data : (Array.isArray(data.data) ? data.data : []);
      console.log("✅ Setting apples state:", normalized.length, "records");
      
      // Always set the data, even if empty (for search results)
      setApples(normalized);
      
      // Cache full dataset when fetching all data (not a search)
      if (!searchTerm) {
        allDataRef.current = normalized;
      }
      
    } catch (e) {
      console.error("❌ Failed to load varieties:", e);
      // If we have cached data, use it even on error
      if (allDataRef.current.length > 0) {
        console.log("⚠️ Using cached data after fetch error");
        setApples(allDataRef.current);
      } else {
        setApples([]);
      }
    } finally {
      setLoading(false);
    }
  };

  // Initial data fetch
  useEffect(() => {
    fetchData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  
  // Update showSuggest based on query
  useEffect(() => {
    if (manuallyClosedRef.current) {
      manuallyClosedRef.current = false;
      return;
    }
    setShowSuggest(Boolean(query.trim() && suggestions.length > 0));
  }, [query, suggestions]);

  // Close dropdown on outside click
  useEffect(() => {
    const onDoc = (e) => {
      if (!e.target.closest('.av-searchbox')) { 
        manuallyClosedRef.current = true;
        setShowSuggest(false); 
        setActiveIndex(-1); 
      }
      // Close download dropdown if clicking outside
      if (downloadDropdownRef.current && !downloadDropdownRef.current.contains(e.target)) {
        setShowDownloadDropdown(false);
      }
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, []);
  
  // Run search and update data
  const runSearch = async (term) => {
    manuallyClosedRef.current = true;
    await fetchData(term);
    setShowSuggest(false);
  };

  // Handle picking a suggestion
  const handlePick = (value) => {
    manuallyClosedRef.current = true;
    setQuery(value);
    setShowSuggest(false);
    setActiveIndex(-1);
    inputRef.current?.blur();
    runSearch(value);
  };

  // Input change handler
  const onInputChange = (e) => {
    const v = e.target.value;
    setQuery(v);
    setActiveIndex(-1);
    // If input is cleared, hide suggestions and restore full dataset
    if (!v.trim()) {
      setShowSuggest(false);
      // If we have cached data, restore it
      if (allDataRef.current.length > 0) {
        setApples(allDataRef.current);
      } else if (apples.length === 0) {
        // If no data and no cache, try fetching again
        fetchData();
      }
    }
  };
  
  // Keyboard handlers for autocomplete
  const onKeyDown = (e) => {
    if (e.key === 'Escape') { 
      setShowSuggest(false); 
      setActiveIndex(-1); 
      return; 
    }
    if (!showSuggest || !suggestions.length) {
      if (e.key === 'Enter') {
        runSearch(query);
      }
      return;
    }
    
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex(i => (i + 1) % suggestions.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex(i => (i - 1 + suggestions.length) % suggestions.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (activeIndex >= 0 && suggestions[activeIndex]) {
        handlePick(suggestions[activeIndex]);
      } else {
        runSearch(query);
      }
    }
  };

  const filtered = useMemo(() => {
    if (!apples || apples.length === 0) {
      return [];
    }
    
    const q = query.trim().toLowerCase();
    const filteredData = apples.filter((row) => {
      // Search query filter - only apply if query is not empty
      const byQuery = !q ? true :
        (row?.CULTIVAR_NAME || "").toLowerCase().includes(q) ||
        (row?.ACCESSION || "").toLowerCase().includes(q) ||
        String(row?.ACNO || "").toLowerCase().includes(q);

      // Filter dropdowns - only filter if a value is selected (empty string means "All")
      const match =
        (!filters.acno || filters.acno === "" || String(row?.ACNO || "") === String(filters.acno)) &&
        (!filters.accession || filters.accession === "" || (row?.ACCESSION || "") === filters.accession) &&
        (!filters.country || filters.country === "" || (row?.E_ORIGIN_COUNTRY || "") === filters.country) &&
        (!filters.province || filters.province === "" || (row?.E_ORIGIN_PROVINCE || "") === filters.province) &&
        (!filters.city || filters.city === "" || (row?.E_ORIGIN_CITY || "") === filters.city) &&
        (!filters.pedigree || filters.pedigree === "" || (row?.E_PEDIGREE || "") === filters.pedigree);

      return byQuery && match;
    });
    
    // Debug log to help identify issues
    if (apples.length > 0 && filteredData.length === 0) {
      console.log("⚠️ All data filtered out:", { applesCount: apples.length, query: q, filters });
    }
    
    return filteredData;
  }, [apples, query, filters]);

  // Selection handlers
  const handleSelectRecord = (recordId) => {
    setSelectedRecords(prev => {
      const newSet = new Set(prev);
      if (newSet.has(recordId)) {
        newSet.delete(recordId);
      } else {
        newSet.add(recordId);
      }
      return newSet;
    });
  };

  const handleClearSelection = () => {
    setSelectedRecords(new Set());
  };

  const handleDeleteSelected = () => {
    if (selectedRecords.size === 0) return;
    
    // Remove selected records from filtered list first to get their actual data
    const recordsToDelete = filtered.filter((record, index) => {
      const recordId = getRecordId(record, index);
      return selectedRecords.has(recordId);
    });
    
    // Remove selected records from apples state by matching actual record data
    setApples(prev => {
      return prev.filter(record => {
        // Check if this record matches any of the records to delete
        return !recordsToDelete.some(toDelete => {
          // Match by _id or id first
          if ((toDelete._id || toDelete.id) && (record._id || record.id)) {
            return (toDelete._id || toDelete.id) === (record._id || record.id);
          }
          // Match by ACNO and ACCESSION
          const toDeleteACNO = toDelete.ACNO ?? toDelete.acno ?? '';
          const toDeleteACCESSION = toDelete.ACCESSION ?? toDelete.accession ?? '';
          const recordACNO = record.ACNO ?? record.acno ?? '';
          const recordACCESSION = record.ACCESSION ?? record.accession ?? '';
          return toDeleteACNO === recordACNO && toDeleteACCESSION === recordACCESSION;
        });
      });
    });
    
    // Also remove from cached data
    if (allDataRef.current.length > 0) {
      allDataRef.current = allDataRef.current.filter(record => {
        return !recordsToDelete.some(toDelete => {
          // Match by _id or id first
          if ((toDelete._id || toDelete.id) && (record._id || record.id)) {
            return (toDelete._id || toDelete.id) === (record._id || record.id);
          }
          // Match by ACNO and ACCESSION
          const toDeleteACNO = toDelete.ACNO ?? toDelete.acno ?? '';
          const toDeleteACCESSION = toDelete.ACCESSION ?? toDelete.accession ?? '';
          const recordACNO = record.ACNO ?? record.acno ?? '';
          const recordACCESSION = record.ACCESSION ?? record.accession ?? '';
          return toDeleteACNO === recordACNO && toDeleteACCESSION === recordACCESSION;
        });
      });
    }
    
    // Clear selection
    setSelectedRecords(new Set());
  };

  const handleSelectAll = () => {
    if (filtered.length === 0) return;
    
    const allSelected = filtered.every((record, index) => 
      selectedRecords.has(getRecordId(record, index))
    );
    
    if (allSelected) {
      // Deselect all filtered records
      setSelectedRecords(prev => {
        const newSet = new Set(prev);
        filtered.forEach((record, index) => {
          newSet.delete(getRecordId(record, index));
        });
        return newSet;
      });
    } else {
      // Select all filtered records
      setSelectedRecords(prev => {
        const newSet = new Set(prev);
        filtered.forEach((record, index) => {
          newSet.add(getRecordId(record, index));
        });
        return newSet;
      });
    }
  };

  const isAllSelected = filtered.length > 0 && filtered.every((record, index) => 
    selectedRecords.has(getRecordId(record, index))
  );

  const isIndeterminate = filtered.length > 0 && 
    filtered.some((record, index) => selectedRecords.has(getRecordId(record, index))) &&
    !isAllSelected;

  return (
    <div className="libv2-page">
      <aside className="libv2-sidebar">
        <FilterSidebar
          data={apples}
          value={filters}
          onChange={setFilters}
          onReset={() => setFilters({ acno:"", accession:"", country:"", province:"", city:"", pedigree:"" })}
        />
      </aside>

      <main className="libv2-main">
        <div className="libv2-search-section">
          <div className="libv2-searchRow">
            <div ref={searchBoxRef} className="av-searchbox av-autocomplete" style={{ position: "relative", width: "100%" }}>
              <SearchBar
                value={query}
                onChange={onInputChange}
                onSearch={() => {
                  setShowSuggest(false); 
                  setActiveIndex(-1);
                  runSearch(query);
                }}
                onImageSearch={() => alert("Image search coming soon")}
                onKeyDown={onKeyDown}
                inputRef={inputRef}
                autoComplete="off"
              >
                <div className="av-chip-group">
                  <div ref={downloadDropdownRef} style={{ position: 'relative', display: 'inline-block' }}>
                    <button 
                      className="btn-csv" 
                      onClick={() => setShowDownloadDropdown(!showDownloadDropdown)}
                      title="Download options"
                      style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
                    >
                      Download {selectedRecords.size > 0 ? `(${selectedRecords.size})` : ''}
                      <ChevronDown size={16} />
                    </button>
                    {showDownloadDropdown && (
                      <div style={{
                        position: 'absolute',
                        top: '100%',
                        left: 0,
                        marginTop: '4px',
                        backgroundColor: 'white',
                        border: '1px solid #e5e7eb',
                        borderRadius: '8px',
                        boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
                        zIndex: 100,
                        minWidth: '150px',
                        overflow: 'hidden'
                      }}>
                        <button
                          onClick={() => {
                            const dataToExport = allDataRef.current.length > 0 ? allDataRef.current : apples;
                            exportCSV(dataToExport, selectedRecords.size > 0 ? selectedRecords : null, setErrorMessage);
                            setShowDownloadDropdown(false);
                          }}
                          style={{
                            width: '100%',
                            padding: '10px 16px',
                            textAlign: 'left',
                            border: 'none',
                            background: 'transparent',
                            cursor: 'pointer',
                            fontSize: '14px',
                            color: '#1f2937'
                          }}
                          onMouseEnter={(e) => e.target.style.backgroundColor = '#f3f4f6'}
                          onMouseLeave={(e) => e.target.style.backgroundColor = 'transparent'}
                        >
                          CSV
                        </button>
                        <button
                          onClick={() => {
                            const dataToExport = allDataRef.current.length > 0 ? allDataRef.current : apples;
                            exportPDF(dataToExport, selectedRecords.size > 0 ? selectedRecords : null, API_BASE, setErrorMessage);
                            setShowDownloadDropdown(false);
                          }}
                          style={{
                            width: '100%',
                            padding: '10px 16px',
                            textAlign: 'left',
                            border: 'none',
                            background: 'transparent',
                            cursor: 'pointer',
                            fontSize: '14px',
                            color: '#1f2937',
                            borderTop: '1px solid #e5e7eb'
                          }}
                          onMouseEnter={(e) => e.target.style.backgroundColor = '#f3f4f6'}
                          onMouseLeave={(e) => e.target.style.backgroundColor = 'transparent'}
                        >
                          PDF
                        </button>
                      </div>
                    )}
                  </div>
                  {selectedRecords.size > 0 && (
                    <>
                      <button
                        onClick={handleClearSelection}
                        title="Clear selection"
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '6px',
                          padding: '8px 16px',
                          backgroundColor: '#6c757d',
                          color: 'white',
                          border: 'none',
                          borderRadius: '8px',
                          cursor: 'pointer',
                          fontSize: '14px',
                          fontWeight: '500',
                          marginLeft: '8px'
                        }}
                        onMouseEnter={(e) => e.target.style.backgroundColor = '#5a6268'}
                        onMouseLeave={(e) => e.target.style.backgroundColor = '#6c757d'}
                      >
                        <X size={16} />
                        Clear
                      </button>
                      <button
                        onClick={handleDeleteSelected}
                        title="Delete selected"
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '6px',
                          padding: '8px 16px',
                          backgroundColor: '#dc3545',
                          color: 'white',
                          border: 'none',
                          borderRadius: '8px',
                          cursor: 'pointer',
                          fontSize: '14px',
                          fontWeight: '500',
                          marginLeft: '8px'
                        }}
                        onMouseEnter={(e) => e.target.style.backgroundColor = '#c82333'}
                        onMouseLeave={(e) => e.target.style.backgroundColor = '#dc3545'}
                      >
                        <Trash2 size={16} />
                        Delete {selectedRecords.size > 0 ? `(${selectedRecords.size})` : ''}
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    className={`pill ${viewMode === 'table' ? 'pill-active' : ''}`}
                    onClick={() => setViewMode('table')}
                  >
                    Table
                  </button>
                  <button
                    type="button"
                    className={`pill ${viewMode === 'pictures' ? 'pill-active' : ''}`}
                    onClick={() => setViewMode('pictures')}
                  >
                    Pictures
                  </button>
                </div>
              </SearchBar>
              
              {/* Single clean dropdown showing only one column */}
              {showSuggest && suggestions.length > 0 && (
                <div
                  className="av-suggest"
                  style={{
                    position: "absolute",
                    top: "100%",
                    left: 0,
                    right: 0,
                    zIndex: 50,
                    maxHeight: "320px",
                    overflowY: "auto",
                    background: "white",
                    border: "1px solid rgba(0,0,0,0.08)",
                    borderRadius: "8px",
                    boxShadow: "0 10px 20px rgba(0,0,0,0.08)"
                  }}
                  role="listbox"
                  aria-label={isAccessionMode ? "Accession suggestions" : "Cultivar suggestions"}
                >
                  {suggestions.map((s, i) => (
                    <div
                      key={s}
                      role="option"
                      aria-selected={i === activeIndex}
                      className={"av-suggest-item" + (i === activeIndex ? " active" : "")}
                      onMouseDown={(e) => { e.preventDefault(); handlePick(s); }}
                      onMouseEnter={() => setActiveIndex(i)}
                      style={{
                        padding: "10px 12px",
                        cursor: "pointer",
                        background: i === activeIndex ? "rgba(0,0,0,0.05)" : "transparent",
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis"
                      }}
                    >
                      {s}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="libv2-content">
          {loading ? <div className="libv2-skeleton">Loading varieties…</div>
                   : !apples || apples.length === 0 ? (
                     <div className="av-empty-state" style={{ padding: "40px", textAlign: "center", color: "#666" }}>
                       <p>No data available. Please ensure the backend server is running on {API_BASE}</p>
                       <button 
                         onClick={() => fetchData()} 
                         style={{ marginTop: "16px", padding: "8px 16px", cursor: "pointer" }}
                       >
                         Retry
                       </button>
                     </div>
                   ) : viewMode === 'table' ? (
                     <div className="av-table-card">
                       <table className="av-table">
                         <thead>
                           <tr>
                             <th style={{ width: '80px', textAlign: 'center' }}>
                               <input
                                 type="checkbox"
                                 checked={isAllSelected}
                                 ref={input => {
                                   if (input) input.indeterminate = isIndeterminate;
                                 }}
                                 onChange={handleSelectAll}
                                 title="Select All"
                               />
                             </th>
                             <th>ACNO</th>
                             <th>ACCESSION</th>
                             <th style={{ lineHeight: '1.4' }}>
                               <div style={{ display: 'block' }}>CULTIVAR</div>
                               <div style={{ display: 'block' }}>NAME</div>
                             </th>
                             <th style={{ lineHeight: '1.4' }}>
                               <div style={{ display: 'block' }}>E ORIGIN</div>
                               <div style={{ display: 'block' }}>COUNTRY</div>
                             </th>
                             <th style={{ lineHeight: '1.4' }}>
                               <div style={{ display: 'block' }}>E ORIGIN</div>
                               <div style={{ display: 'block' }}>PROVINCE</div>
                             </th>
                             <th style={{ lineHeight: '1.4' }}>
                               <div style={{ display: 'block' }}>E ORIGIN</div>
                               <div style={{ display: 'block' }}>CITY</div>
                             </th>
                             <th>E PEDIGREE</th>
                             <th>E GENUS</th>
                             <th>E SPECIES</th>
                           </tr>
                         </thead>
                         <tbody>
                           {(filtered && filtered.length > 0) ? filtered.map((a, i) => {
                             const recordId = getRecordId(a, i);
                             const isSelected = selectedRecords.has(recordId);
                             return (
                               <tr key={recordId} style={{ backgroundColor: isSelected ? 'rgba(0, 123, 255, 0.1)' : '' }}>
                                 <td style={{ textAlign: 'center', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}>
                                   <input
                                     type="checkbox"
                                     checked={isSelected}
                                     onChange={() => handleSelectRecord(recordId)}
                                     style={{ cursor: 'pointer' }}
                                   />
                                   <Trash2 size={16} style={{ color: '#dc3545', cursor: 'pointer' }} />
                                 </td>
                                 {renderCell(a.ACNO ?? a.acno ?? '')}
                                 {renderCell(a.ACCESSION ?? a.accession ?? '')}
                                 {renderCell(a.CULTIVAR_NAME ?? a.cultivar_name ?? a.name ?? '')}
                                 {renderCell(a.E_ORIGIN_COUNTRY ?? a.origin_country ?? '')}
                                 {renderCell(a.E_ORIGIN_PROVINCE ?? a.origin_province ?? '')}
                                 {renderCell(a.E_ORIGIN_CITY ?? a.origin_city ?? '')}
                                 {renderCell(a.E_PEDIGREE ?? a.pedigree ?? '')}
                                 {renderCell(a.E_GENUS ?? a.genus ?? 'Malus')}
                                 {renderCell(a.E_SPECIES ?? a.species ?? '')}
                               </tr>
                             );
                           }) : (
                             <tr>
                               <td className="av-empty" colSpan={10}>No results.</td>
                             </tr>
                           )}
                         </tbody>
                       </table>
                     </div>
                   ) : (
                     <div className="av-pictures-wrap">
                       {(filtered && filtered.length > 0) ? (
                         <div className="av-pictures-card">
                           <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                             <h3 className="av-result-title">Result ({filtered.length} {filtered.length === 1 ? 'record' : 'records'})</h3>
                             <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                               <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                                 <input
                                   type="checkbox"
                                   checked={isAllSelected}
                                   ref={input => {
                                     if (input) input.indeterminate = isIndeterminate;
                                   }}
                                   onChange={handleSelectAll}
                                 />
                                 <span>Select All</span>
                               </label>
                               {selectedRecords.size > 0 && (
                                 <>
                                   <span style={{ color: '#666', fontSize: '14px' }}>
                                     {selectedRecords.size} selected
                                   </span>
                                   <button
                                     onClick={handleClearSelection}
                                     title="Clear selection"
                                     style={{
                                       display: 'flex',
                                       alignItems: 'center',
                                       gap: '6px',
                                       padding: '8px 16px',
                                       backgroundColor: '#6c757d',
                                       color: 'white',
                                       border: 'none',
                                       borderRadius: '8px',
                                       cursor: 'pointer',
                                       fontSize: '14px',
                                       fontWeight: '500'
                                     }}
                                     onMouseEnter={(e) => e.target.style.backgroundColor = '#5a6268'}
                                     onMouseLeave={(e) => e.target.style.backgroundColor = '#6c757d'}
                                   >
                                     <X size={16} />
                                     Clear
                                   </button>
                                   <button
                                     onClick={handleDeleteSelected}
                                     title="Delete selected"
                                     style={{
                                       display: 'flex',
                                       alignItems: 'center',
                                       gap: '6px',
                                       padding: '8px 16px',
                                       backgroundColor: '#dc3545',
                                       color: 'white',
                                       border: 'none',
                                       borderRadius: '8px',
                                       cursor: 'pointer',
                                       fontSize: '14px',
                                       fontWeight: '500'
                                     }}
                                     onMouseEnter={(e) => e.target.style.backgroundColor = '#c82333'}
                                     onMouseLeave={(e) => e.target.style.backgroundColor = '#dc3545'}
                                   >
                                     <Trash2 size={16} />
                                     Delete {selectedRecords.size > 0 ? `(${selectedRecords.size})` : ''}
                                   </button>
                                 </>
                               )}
                             </div>
                           </div>
                           <div className="av-pictures-grid">
                             {filtered.map((a, i) => {
                               const recordId = getRecordId(a, i);
                               const isSelected = selectedRecords.has(recordId);
                               const title = a.CULTIVAR_NAME ?? a.cultivar_name ?? a.name ?? 'Unknown';
                               const acc = a.ACCESSION ?? a.accession ?? '';
                               const imgs = (a.images && Array.isArray(a.images)) ? a.images : [];
                               const first = imgs.length > 0 ? imgs[0] : null;
                               // Handle both /images/ and /data/ paths with proper API URL
                               const imageUrl = first ? 
                                 (first.startsWith('/images/') || first.startsWith('/data/') ? `${API_BASE}${first}` : first) : 
                                 null;
                               return (
                                 <div 
                                   className="av-card" 
                                   key={recordId}
                                   style={{ 
                                     position: 'relative',
                                     border: isSelected ? '3px solid #007bff' : 'none',
                                     borderRadius: '8px'
                                   }}
                                 >
                                   <div style={{ 
                                     position: 'absolute', 
                                     top: '8px', 
                                     left: '8px', 
                                     zIndex: 10,
                                     display: 'flex',
                                     alignItems: 'center',
                                     gap: '8px'
                                   }}>
                                     <input
                                       type="checkbox"
                                       checked={isSelected}
                                       onChange={() => handleSelectRecord(recordId)}
                                       style={{ cursor: 'pointer' }}
                                     />
                                     <Trash2 size={16} style={{ color: '#dc3545', cursor: 'pointer' }} />
                                   </div>
                                   <div className="av-card-img">
                                     {imageUrl ? (
                                       <img src={imageUrl} alt={title} loading="lazy" onError={(e) => { e.target.style.display = 'none'; e.target.nextSibling.style.display = 'flex'; }} />
                                     ) : null}
                                     <div className="av-noimg" style={{ display: imageUrl ? 'none' : 'flex' }}>No Image</div>
                                   </div>
                                   <div className="av-card-meta">
                                     <div className="av-card-title">{title}</div>
                                     <div className="av-card-sub">Accession: {acc || 'N/A'}</div>
                                   </div>
                                 </div>
                               );
                             })}
                           </div>
                         </div>
                       ) : (
                         <div className="av-nopics">No pictures to show.</div>
                       )}
                     </div>
                   )}
        </div>
      </main>
      
      {/* Error message on right side */}
      {errorMessage && (
        <div
          style={{
            position: 'fixed',
            top: '20px',
            right: '20px',
            backgroundColor: '#dc3545',
            color: 'white',
            padding: '16px 20px',
            borderRadius: '8px',
            boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
            zIndex: 10000,
            display: 'flex',
            alignItems: 'center',
            gap: '12px',
            minWidth: '300px',
            maxWidth: '400px',
            animation: 'slideIn 0.3s ease-out'
          }}
        >
          <span style={{ flex: 1 }}>{errorMessage}</span>
          <button
            onClick={() => setErrorMessage(null)}
            style={{
              background: 'transparent',
              border: 'none',
              color: 'white',
              cursor: 'pointer',
              fontSize: '18px',
              padding: '0',
              lineHeight: '1',
              fontWeight: 'bold'
            }}
          >
            ×
          </button>
          <style>{`
            @keyframes slideIn {
              from {
                transform: translateX(100%);
                opacity: 0;
              }
              to {
                transform: translateX(0);
                opacity: 1;
              }
            }
          `}</style>
        </div>
      )}
    </div>
  );
}

// Helper function to get record ID (same as component's getRecordId)
function getRecordIdForExport(record, index) {
  if (record._id) return record._id;
  if (record.id) return record.id;
  const acno = record.ACNO ?? record.acno ?? '';
  const accession = record.ACCESSION ?? record.accession ?? '';
  if (acno || accession) {
    return `${acno}_${accession}`;
  }
  return `record_${index}`;
}

async function exportCSV(rows, selectedIds = null, setErrorMessage = null) {
  if (!rows?.length) {
    if (setErrorMessage) {
      setErrorMessage("No rows to export.");
      setTimeout(() => setErrorMessage(null), 5000);
    } else {
      alert("No rows to export.");
    }
    return;
  }
  
  // Require selection for download
  if (!selectedIds || selectedIds.size === 0) {
    if (setErrorMessage) {
      setErrorMessage("To download, select the apples");
      setTimeout(() => setErrorMessage(null), 5000);
    } else {
      alert("To download, select the apples");
    }
    return;
  }
  
  // Filter to selected records
  let rowsToExport = rows.filter((row, index) => {
    const recordId = getRecordIdForExport(row, index);
    return selectedIds.has(recordId);
  });
  
  if (rowsToExport.length === 0) {
    if (setErrorMessage) {
      setErrorMessage("No selected records to export. Please select at least one record.");
      setTimeout(() => setErrorMessage(null), 5000);
    } else {
      alert("No selected records to export. Please select at least one record.");
    }
    return;
  }
  
  const { utils, writeFile } = await import("xlsx");
  const sheet = utils.json_to_sheet(rowsToExport);
  const book = utils.book_new();
  utils.book_append_sheet(book, sheet, "Varieties");
  const filename = `appleverse_selected_${rowsToExport.length}_records.csv`;
  writeFile(book, filename);
}

async function downloadSelectedImages(rows, selectedIds, apiBase) {
  if (!selectedIds || selectedIds.size === 0) {
    return alert("Please select at least one apple to download images.");
  }
  
  // Filter to selected records
  const selectedRows = rows.filter((row, index) => {
    const recordId = getRecordIdForExport(row, index);
    return selectedIds.has(recordId);
  });
  
  if (selectedRows.length === 0) {
    return alert("No selected records found.");
  }
  
  // Collect all images from selected records
  const imagesToDownload = [];
  for (const row of selectedRows) {
    const imgs = (row.images && Array.isArray(row.images)) ? row.images : [];
    const cultivarName = (row.CULTIVAR_NAME ?? row.cultivar_name ?? row.name ?? 'Unknown').replace(/[^a-zA-Z0-9]/g, '_');
    const accession = (row.ACCESSION ?? row.accession ?? '').replace(/[^a-zA-Z0-9]/g, '_');
    
    for (let i = 0; i < imgs.length; i++) {
      const imgPath = imgs[i];
      const imageUrl = imgPath.startsWith('/images/') || imgPath.startsWith('/data/') 
        ? `${apiBase}${imgPath}` 
        : imgPath;
      
      // Get file extension from URL
      const ext = imgPath.match(/\.(jpg|jpeg|png|webp|gif)$/i)?.[0] || '.jpg';
      const filename = `${cultivarName}_${accession}_${i + 1}${ext}`;
      
      imagesToDownload.push({ url: imageUrl, filename });
    }
  }
  
  if (imagesToDownload.length === 0) {
    return alert("No images found for selected apples.");
  }
  
  // Download images one by one
  for (const { url, filename } of imagesToDownload) {
    try {
      const response = await fetch(url);
      if (!response.ok) continue;
      
      const blob = await response.blob();
      const blobUrl = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(blobUrl);
      
      // Small delay to avoid overwhelming the browser
      await new Promise(resolve => setTimeout(resolve, 100));
    } catch (error) {
      console.error(`Failed to download ${filename}:`, error);
    }
  }
  
  alert(`Downloaded ${imagesToDownload.length} image(s) from ${selectedRows.length} selected apple(s).`);
}

async function exportPDF(rows, selectedIds = null, apiBase, setErrorMessage = null) {
  if (!rows?.length) {
    if (setErrorMessage) {
      setErrorMessage("No rows to export.");
      setTimeout(() => setErrorMessage(null), 5000);
    } else {
      alert("No rows to export.");
    }
    return;
  }
  
  // Require selection for download
  if (!selectedIds || selectedIds.size === 0) {
    if (setErrorMessage) {
      setErrorMessage("To download, select the apples");
      setTimeout(() => setErrorMessage(null), 5000);
    } else {
      alert("To download, select the apples");
    }
    return;
  }
  
  // Filter to selected records
  let rowsToExport = rows.filter((row, index) => {
    const recordId = getRecordIdForExport(row, index);
    return selectedIds.has(recordId);
  });
  
  if (rowsToExport.length === 0) {
    if (setErrorMessage) {
      setErrorMessage("No selected records to export. Please select at least one record.");
      setTimeout(() => setErrorMessage(null), 5000);
    } else {
      alert("No selected records to export. Please select at least one record.");
    }
    return;
  }

  try {
    const { jsPDF } = await import("jspdf");
    const JSZip = (await import("jszip")).default;

    // Create PDFs for each record
    const pdfs = [];
    
    for (const row of rowsToExport) {
      const doc = new jsPDF();
      const pageWidth = doc.internal.pageSize.getWidth();
      const pageHeight = doc.internal.pageSize.getHeight();
      const margin = 15;
      const leftWidth = pageWidth * 0.45; // Left side for data
      const rightWidth = pageWidth * 0.45; // Right side for images
      const rightStart = pageWidth * 0.52;
      
      let yPos = margin;
      
      // Title
      doc.setFontSize(18);
      doc.setTextColor(231, 76, 60);
      const cultivarName = row.CULTIVAR_NAME ?? row.cultivar_name ?? row.name ?? 'Unknown';
      doc.text(cultivarName, margin, yPos);
      yPos += 10;
      
      // Accession
      doc.setFontSize(12);
      doc.setTextColor(52, 73, 94);
      const accession = row.ACCESSION ?? row.accession ?? '';
      doc.text(`Accession: ${accession}`, margin, yPos);
      yPos += 8;
      
      // Divider
      doc.setDrawColor(231, 76, 60);
      doc.setLineWidth(0.5);
      doc.line(margin, yPos, leftWidth + margin, yPos);
      yPos += 8;
      
      // Data fields on left side
      doc.setFontSize(10);
      doc.setTextColor(44, 62, 80);
      const dataFields = [
        { label: 'ACNO', value: row.ACNO ?? row.acno ?? '' },
        { label: 'Origin Country', value: row.E_ORIGIN_COUNTRY ?? row.origin_country ?? '' },
        { label: 'Origin Province', value: row.E_ORIGIN_PROVINCE ?? row.origin_province ?? '' },
        { label: 'Origin City', value: row.E_ORIGIN_CITY ?? row.origin_city ?? '' },
        { label: 'Pedigree', value: row.E_PEDIGREE ?? row.pedigree ?? '' },
        { label: 'Genus', value: row.E_GENUS ?? row.genus ?? 'Malus' },
        { label: 'Species', value: row.E_SPECIES ?? row.species ?? '' },
      ];
      
      let dataY = yPos;
      dataFields.forEach(field => {
        if (field.value) {
          const text = `${field.label}: ${field.value}`;
          const lines = doc.splitTextToSize(text, leftWidth);
          // Check if content would overflow before adding text
          const lineHeight = 5;
          const totalHeight = lines.length * lineHeight + 2;
          if (dataY + totalHeight > pageHeight - margin) {
            doc.addPage();
            dataY = margin;
          }
          doc.text(lines, margin, dataY);
          dataY += lines.length * lineHeight + 2;
        }
      });
      
      // Images on right side
      const imgs = (row.images && Array.isArray(row.images)) ? row.images : [];
      let imageY = yPos;
      const imageSize = 45; // Height for each image
      const imageSpacing = 8;
      
      // Calculate image width (2/3 of current rightWidth) and align to right
      const imageWidth = rightWidth * (2/3);
      const imageX = rightStart + rightWidth - imageWidth; // Align to right edge
      
      if (imgs.length === 0) {
        // Show "No images" text centered on right side
        doc.setFontSize(12);
        doc.setTextColor(150, 150, 150);
        const noImagesText = 'No images';
        const textWidth = doc.getTextWidth(noImagesText);
        const centerX = rightStart + (rightWidth / 2) - (textWidth / 2);
        doc.text(noImagesText, centerX, imageY);
      } else {
        // Load and add images
        let imagesLoaded = 0;
        for (let i = 0; i < Math.min(imgs.length, 4); i++) {
          const imgPath = imgs[i];
          const imageUrl = imgPath.startsWith('/images/') || imgPath.startsWith('/data/') 
            ? `${apiBase}${imgPath}` 
            : imgPath;
          
          try {
            // Use img element to load and verify image
            const img = new Image();
            img.crossOrigin = 'anonymous';
            
            const imageLoaded = await new Promise((resolve) => {
              img.onload = () => resolve(true);
              img.onerror = () => resolve(false);
              img.src = imageUrl;
              
              // Timeout after 5 seconds
              setTimeout(() => resolve(false), 5000);
            });
            
            if (imageLoaded && img.complete && img.naturalWidth > 0) {
              // Create canvas to convert image to data URL
              const canvas = document.createElement('canvas');
              canvas.width = img.naturalWidth;
              canvas.height = img.naturalHeight;
              const ctx = canvas.getContext('2d');
              ctx.drawImage(img, 0, 0);
              
              const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
              
              // Determine image format
              let format = 'JPEG';
              if (imgPath.toLowerCase().endsWith('.png')) {
                const pngDataUrl = canvas.toDataURL('image/png');
                format = 'PNG';
                doc.addImage(pngDataUrl, format, imageX, imageY, imageWidth, imageSize);
              } else {
                doc.addImage(dataUrl, format, imageX, imageY, imageWidth, imageSize);
              }
              
              imagesLoaded++;
              imageY += imageSize + imageSpacing;
              
              // Only add a new page if there are more images AND the next image would overflow
              if (i < imgs.length - 1 && imageY + imageSize > pageHeight - margin) {
                doc.addPage();
                imageY = margin;
              }
            } else {
              // Show placeholder for failed image load
              doc.setFontSize(10);
              doc.setTextColor(150, 150, 150);
              const unavailableText = 'Image unavailable';
              const textWidth = doc.getTextWidth(unavailableText);
              const centerX = rightStart + (rightWidth / 2) - (textWidth / 2);
              doc.text(unavailableText, centerX, imageY);
              imageY += 15;
            }
          } catch (error) {
            console.error(`Failed to load image ${imageUrl}:`, error);
            // Show placeholder for error
            doc.setFontSize(10);
            doc.setTextColor(150, 150, 150);
            const unavailableText = 'Image unavailable';
            const textWidth = doc.getTextWidth(unavailableText);
            const centerX = rightStart + (rightWidth / 2) - (textWidth / 2);
            doc.text(unavailableText, centerX, imageY);
            imageY += 15;
          }
        }
        
        // If no images loaded at all, show "No images" centered
        if (imagesLoaded === 0) {
          doc.setFontSize(12);
          doc.setTextColor(150, 150, 150);
          const noImagesText = 'No images';
          const textWidth = doc.getTextWidth(noImagesText);
          const centerX = rightStart + (rightWidth / 2) - (textWidth / 2);
          doc.text(noImagesText, centerX, yPos);
        }
      }
      
      const pdfBlob = doc.output('blob');
      const cultivarNameSafe = cultivarName.replace(/[^a-zA-Z0-9]/g, '_');
      pdfs.push({ blob: pdfBlob, filename: `${cultivarNameSafe}_${accession || 'unknown'}.pdf` });
    }
    
    // If multiple PDFs, create ZIP file
    if (pdfs.length > 1) {
      const zip = new JSZip();
      pdfs.forEach(({ blob, filename }) => {
        zip.file(filename, blob);
      });
      
      const zipBlob = await zip.generateAsync({ type: 'blob' });
      const url = window.URL.createObjectURL(zipBlob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `appleverse_selected_${pdfs.length}_apples.zip`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);
      
      alert(`Downloaded ZIP file with ${pdfs.length} PDF files.`);
    } else {
      // Single PDF - download directly
      const url = window.URL.createObjectURL(pdfs[0].blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = pdfs[0].filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);
    }
  } catch (error) {
    console.error("PDF export error:", error);
    alert("Failed to generate PDF. Please try again.");
  }
}

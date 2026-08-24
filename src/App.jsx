import { useState, useEffect } from "react";

const FLOORS = ["B1", "G", "L1", "L2"];
const SPOTS_PER_FLOOR = 12;
const VEHICLE_TYPES = ["Car", "Bike", "Truck"];

const VEHICLE_COLORS = { Car: "#38bdf8", Bike: "#a78bfa", Truck: "#fb923c" };

function generateInitialSpots() {
  const db = {};
  FLOORS.forEach((floor) => {
    db[floor] = Array.from({ length: SPOTS_PER_FLOOR }, (_, i) => ({
      id: `${floor}-${String(i + 1).padStart(2, "0")}`,
      floor,
      number: i + 1,
      status: Math.random() > 0.55 ? "occupied" : "available",
      vehicleType: null,
      licensePlate: null,
      entryTime: null,
      driverName: null,
    }));
  });
  // Pre-fill occupied ones
  Object.values(db)
    .flat()
    .forEach((spot) => {
      if (spot.status === "occupied") {
        const types = VEHICLE_TYPES;
        spot.vehicleType = types[Math.floor(Math.random() * types.length)];
        spot.licensePlate = randomPlate();
        spot.driverName = randomName();
        const mins = Math.floor(Math.random() * 180 + 10);
        spot.entryTime = new Date(Date.now() - mins * 60000).toISOString();
      }
    });
  return db;
}

function randomPlate() {
  const letters = "ABCDEFGHJKLMNPRSTUVWXYZ";
  const digits = "0123456789";
  const l = (n, src) =>
    Array.from({ length: n }, () => src[Math.floor(Math.random() * src.length)]).join("");
  return `MH${l(2, digits)} ${l(2, letters)} ${l(4, digits)}`;
}

function randomName() {
  const names = [
    "Arjun Mehta","Priya Sharma","Rohit Verma","Anjali Singh","Karan Patel",
    "Sneha Joshi","Vikram Nair","Divya Rao","Amit Kumar","Riya Desai",
  ];
  return names[Math.floor(Math.random() * names.length)];
}

function formatDuration(entryISO) {
  const ms = Date.now() - new Date(entryISO).getTime();
  const m = Math.floor(ms / 60000);
  const h = Math.floor(m / 60);
  return h > 0 ? `${h}h ${m % 60}m` : `${m}m`;
}

function calcFee(entryISO, vehicleType) {
  const ms = Date.now() - new Date(entryISO).getTime();
  const hours = ms / 3600000;
  const rate = vehicleType === "Truck" ? 60 : vehicleType === "Car" ? 40 : 20;
  return Math.max(rate, Math.ceil(hours) * rate);
}

export default function SmartParking() {
  const [spots, setSpots] = useState(generateInitialSpots);
  const [activeFloor, setActiveFloor] = useState("G");
  const [selectedSpot, setSelectedSpot] = useState(null);
  const [modal, setModal] = useState(null); // 'checkin' | 'checkout' | 'detail'
  const [form, setForm] = useState({ name: "", plate: "", type: "Car" });
  const [toast, setToast] = useState(null);
  const [searchPlate, setSearchPlate] = useState("");
  const [tick, setTick] = useState(0);
  const [dbLog, setDbLog] = useState([]);

  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 30000);
    return () => clearInterval(id);
  }, []);

  const showToast = (msg, type = "success") => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3000);
  };

  const allSpots = Object.values(spots).flat();
  const occupied = allSpots.filter((s) => s.status === "occupied").length;
  const available = allSpots.filter((s) => s.status === "available").length;
  const revenue = allSpots
    .filter((s) => s.status === "occupied" && s.entryTime)
    .reduce((sum, s) => sum + calcFee(s.entryTime, s.vehicleType), 0);

  const searchResult =
    searchPlate.length >= 4
      ? allSpots.find((s) => s.licensePlate?.toLowerCase().includes(searchPlate.toLowerCase()))
      : null;

  const handleSpotClick = (spot) => {
    setSelectedSpot(spot);
    setModal(spot.status === "available" ? "checkin" : "detail");
    setForm({ name: "", plate: "", type: "Car" });
  };

  const handleCheckIn = () => {
    if (!form.name || !form.plate) return showToast("Fill all fields", "error");
    setSpots((prev) => {
      const updated = { ...prev };
      updated[selectedSpot.floor] = updated[selectedSpot.floor].map((s) =>
        s.id === selectedSpot.id
          ? {
              ...s,
              status: "occupied",
              driverName: form.name,
              licensePlate: form.plate.toUpperCase(),
              vehicleType: form.type,
              entryTime: new Date().toISOString(),
            }
          : s
      );
      return updated;
    });
    setDbLog((l) => [
      { time: new Date().toLocaleTimeString(), op: "INSERT", table: "parking_records", detail: `Spot ${selectedSpot.id} → ${form.plate.toUpperCase()} (${form.type})` },
      ...l.slice(0, 14),
    ]);
    showToast(`✓ ${form.plate.toUpperCase()} checked into ${selectedSpot.id}`);
    setModal(null);
  };

  const handleCheckOut = (spot) => {
    const fee = calcFee(spot.entryTime, spot.vehicleType);
    setSpots((prev) => {
      const updated = { ...prev };
      updated[spot.floor] = updated[spot.floor].map((s) =>
        s.id === spot.id
          ? { ...s, status: "available", driverName: null, licensePlate: null, vehicleType: null, entryTime: null }
          : s
      );
      return updated;
    });
    setDbLog((l) => [
      { time: new Date().toLocaleTimeString(), op: "UPDATE", table: "parking_records", detail: `Spot ${spot.id} freed · Fee ₹${fee}` },
      ...l.slice(0, 14),
    ]);
    showToast(`₹${fee} collected · Spot ${spot.id} freed`);
    setModal(null);
  };

  const floorStats = (floor) => {
    const s = spots[floor];
    const occ = s.filter((x) => x.status === "occupied").length;
    return { occ, total: s.length, pct: Math.round((occ / s.length) * 100) };
  };

  return (
    <div style={S.root}>
      {/* HEADER */}
      <header style={S.header}>
        <div style={S.logo}>
          <span style={S.logoIcon}>⬡</span>
          <div>
            <div style={S.logoTitle}>PARKWISE</div>
            <div style={S.logoSub}>Smart Parking Management System</div>
          </div>
        </div>
        <div style={S.searchWrap}>
          <input
            style={S.search}
            placeholder="Search license plate..."
            value={searchPlate}
            onChange={(e) => setSearchPlate(e.target.value)}
          />
          {searchResult && (
            <div style={S.searchResult}>
              <span style={{ color: "#94a3b8" }}>Found: </span>
              <strong style={{ color: "#38bdf8" }}>{searchResult.id}</strong>
              {" — "}{searchResult.licensePlate}{" · "}{searchResult.driverName}
              <button style={S.smallBtn} onClick={() => { setSelectedSpot(searchResult); setModal("detail"); setSearchPlate(""); }}>View</button>
            </div>
          )}
        </div>
        <div style={S.clock}>{new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</div>
      </header>

      {/* KPI ROW */}
      <div style={S.kpiRow}>
        {[
          { label: "Total Spots", value: allSpots.length, icon: "▦", col: "#64748b" },
          { label: "Occupied", value: occupied, icon: "🚗", col: "#f43f5e" },
          { label: "Available", value: available, icon: "✓", col: "#22c55e" },
          { label: "Occupancy", value: `${Math.round((occupied / allSpots.length) * 100)}%`, icon: "◉", col: "#f59e0b" },
          { label: "Est. Revenue", value: `₹${revenue.toLocaleString()}`, icon: "₹", col: "#38bdf8" },
        ].map((k) => (
          <div key={k.label} style={S.kpi}>
            <div style={{ ...S.kpiIcon, color: k.col }}>{k.icon}</div>
            <div style={S.kpiVal}>{k.value}</div>
            <div style={S.kpiLabel}>{k.label}</div>
          </div>
        ))}
      </div>

      <div style={S.main}>
        {/* LEFT: FLOOR MAP */}
        <div style={S.mapPanel}>
          {/* Floor tabs */}
          <div style={S.floorTabs}>
            {FLOORS.map((f) => {
              const st = floorStats(f);
              return (
                <button
                  key={f}
                  style={{ ...S.floorTab, ...(activeFloor === f ? S.floorTabActive : {}) }}
                  onClick={() => setActiveFloor(f)}
                >
                  <div style={S.floorTabName}>{f}</div>
                  <div style={S.floorTabStat}>
                    <div style={{ ...S.miniBar, width: `${st.pct}%`, background: st.pct > 80 ? "#f43f5e" : st.pct > 50 ? "#f59e0b" : "#22c55e" }} />
                  </div>
                  <div style={S.floorTabNum}>{st.total - st.occ} free</div>
                </button>
              );
            })}
          </div>

          {/* Spot grid */}
          <div style={S.spotGrid}>
            <div style={S.gridLabel}>← ENTRANCE &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; EXIT →</div>
            <div style={S.aisle}>
              <div style={S.row}>
                {spots[activeFloor].slice(0, 6).map((spot) => (
                  <SpotCard key={spot.id} spot={spot} onClick={() => handleSpotClick(spot)} tick={tick} />
                ))}
              </div>
              <div style={S.aisleLabel}>AISLE {activeFloor}</div>
              <div style={S.row}>
                {spots[activeFloor].slice(6, 12).map((spot) => (
                  <SpotCard key={spot.id} spot={spot} onClick={() => handleSpotClick(spot)} tick={tick} />
                ))}
              </div>
            </div>
          </div>

          {/* Legend */}
          <div style={S.legend}>
            {[["#22c55e","Available"],["#f43f5e","Occupied"],["#38bdf8","Selected"]].map(([c,l])=>(
              <span key={l} style={S.legendItem}><span style={{...S.dot,background:c}}/>{l}</span>
            ))}
          </div>
        </div>

        {/* RIGHT: DB LOG + FLOOR TABLE */}
        <div style={S.sidePanel}>
          <div style={S.tableCard}>
            <div style={S.cardTitle}>📋 Floor Summary — DATABASE VIEW</div>
            <table style={S.table}>
              <thead>
                <tr>{["Floor","Total","Occupied","Free","Utilization"].map(h=><th key={h} style={S.th}>{h}</th>)}</tr>
              </thead>
              <tbody>
                {FLOORS.map((f) => {
                  const st = floorStats(f);
                  return (
                    <tr key={f} style={activeFloor===f?{background:"rgba(56,189,248,0.07)"}:{}}>
                      <td style={S.td}><span style={S.floorBadge}>{f}</span></td>
                      <td style={S.td}>{st.total}</td>
                      <td style={{...S.td,color:"#f43f5e"}}>{st.occ}</td>
                      <td style={{...S.td,color:"#22c55e"}}>{st.total-st.occ}</td>
                      <td style={S.td}>
                        <div style={S.barWrap}>
                          <div style={{...S.bar,width:`${st.pct}%`,background:st.pct>80?"#f43f5e":st.pct>50?"#f59e0b":"#22c55e"}}/>
                          <span style={S.barPct}>{st.pct}%</span>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div style={S.tableCard}>
            <div style={S.cardTitle}>🗄️ DB Transaction Log</div>
            <div style={S.logList}>
              {dbLog.length === 0 && <div style={{color:"#475569",fontSize:"13px",padding:"8px 0"}}>No transactions yet. Check-in a vehicle to begin.</div>}
              {dbLog.map((l, i) => (
                <div key={i} style={S.logRow}>
                  <span style={{...S.opBadge,background:l.op==="INSERT"?"#166534":l.op==="UPDATE"?"#1e3a5f":"#4c1d1d"}}>{l.op}</span>
                  <span style={{color:"#94a3b8",fontSize:"11px"}}>{l.table}</span>
                  <span style={{color:"#cbd5e1",fontSize:"12px"}}>{l.detail}</span>
                  <span style={{color:"#475569",fontSize:"11px",marginLeft:"auto"}}>{l.time}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* OCCUPIED VEHICLES TABLE */}
      <div style={S.bottomCard}>
        <div style={S.cardTitle}>🚦 Active Parking Records — <span style={{color:"#64748b",fontWeight:400}}>SELECT * FROM parking_records WHERE status = 'OCCUPIED'</span></div>
        <div style={{ overflowX: "auto" }}>
          <table style={S.table}>
            <thead>
              <tr>{["Spot ID","Floor","Driver","License Plate","Vehicle","Entry Time","Duration","Est. Fee","Action"].map(h=><th key={h} style={S.th}>{h}</th>)}</tr>
            </thead>
            <tbody>
              {allSpots.filter(s=>s.status==="occupied").map(s=>(
                <tr key={s.id} style={{borderBottom:"1px solid #1e293b"}}>
                  <td style={{...S.td,fontWeight:700,color:"#38bdf8"}}>{s.id}</td>
                  <td style={S.td}><span style={S.floorBadge}>{s.floor}</span></td>
                  <td style={S.td}>{s.driverName}</td>
                  <td style={{...S.td,fontFamily:"monospace",color:"#e2e8f0"}}>{s.licensePlate}</td>
                  <td style={S.td}><span style={{...S.typeBadge,background:VEHICLE_COLORS[s.vehicleType]+"22",color:VEHICLE_COLORS[s.vehicleType]}}>{s.vehicleType}</span></td>
                  <td style={{...S.td,color:"#94a3b8"}}>{new Date(s.entryTime).toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"})}</td>
                  <td style={S.td}>{formatDuration(s.entryTime)}</td>
                  <td style={{...S.td,color:"#22c55e",fontWeight:700}}>₹{calcFee(s.entryTime,s.vehicleType)}</td>
                  <td style={S.td}><button style={S.exitBtn} onClick={()=>{setSelectedSpot(s);handleCheckOut(s);}}>Exit ✕</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* MODALS */}
      {modal && (
        <div style={S.overlay} onClick={()=>setModal(null)}>
          <div style={S.modalBox} onClick={e=>e.stopPropagation()}>
            {modal === "checkin" && selectedSpot && (
              <>
                <div style={S.modalTitle}>Check-In — Spot <span style={{color:"#38bdf8"}}>{selectedSpot.id}</span></div>
                <div style={S.sqlHint}>INSERT INTO parking_records (spot_id, driver, plate, type, entry_time) VALUES (...)</div>
                <label style={S.label}>Driver Name</label>
                <input style={S.input} value={form.name} onChange={e=>setForm(f=>({...f,name:e.target.value}))} placeholder="e.g. Arjun Mehta" />
                <label style={S.label}>License Plate</label>
                <input style={S.input} value={form.plate} onChange={e=>setForm(f=>({...f,plate:e.target.value}))} placeholder="e.g. MH12 AB 1234" />
                <label style={S.label}>Vehicle Type</label>
                <div style={S.typeRow}>
                  {VEHICLE_TYPES.map(t=>(
                    <button key={t} style={{...S.typeBtn,...(form.type===t?{background:VEHICLE_COLORS[t]+"33",borderColor:VEHICLE_COLORS[t],color:VEHICLE_COLORS[t]}:{})}} onClick={()=>setForm(f=>({...f,type:t}))}>{t}</button>
                  ))}
                </div>
                <div style={S.modalActions}>
                  <button style={S.cancelBtn} onClick={()=>setModal(null)}>Cancel</button>
                  <button style={S.confirmBtn} onClick={handleCheckIn}>Confirm Check-In</button>
                </div>
              </>
            )}
            {modal === "detail" && selectedSpot && selectedSpot.status === "occupied" && (
              <>
                <div style={S.modalTitle}>Spot <span style={{color:"#38bdf8"}}>{selectedSpot.id}</span> — Details</div>
                <div style={S.sqlHint}>SELECT * FROM parking_records WHERE spot_id = '{selectedSpot.id}'</div>
                {[
                  ["Driver", selectedSpot.driverName],
                  ["License Plate", selectedSpot.licensePlate],
                  ["Vehicle Type", selectedSpot.vehicleType],
                  ["Entry Time", new Date(selectedSpot.entryTime).toLocaleTimeString()],
                  ["Duration", formatDuration(selectedSpot.entryTime)],
                  ["Est. Fee", `₹${calcFee(selectedSpot.entryTime, selectedSpot.vehicleType)}`],
                ].map(([k,v])=>(
                  <div key={k} style={S.detailRow}><span style={S.detailKey}>{k}</span><span style={S.detailVal}>{v}</span></div>
                ))}
                <div style={S.modalActions}>
                  <button style={S.cancelBtn} onClick={()=>setModal(null)}>Close</button>
                  <button style={S.exitBtn2} onClick={()=>handleCheckOut(selectedSpot)}>Process Exit & Collect Fee</button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* TOAST */}
      {toast && (
        <div style={{...S.toast,background:toast.type==="error"?"#7f1d1d":"#14532d",borderColor:toast.type==="error"?"#f43f5e":"#22c55e"}}>
          {toast.msg}
        </div>
      )}
    </div>
  );
}

function SpotCard({ spot, onClick }) {
  const occ = spot.status === "occupied";
  return (
    <div style={{
      ...S.spotCard,
      background: occ ? "rgba(244,63,94,0.12)" : "rgba(34,197,94,0.08)",
      borderColor: occ ? "#f43f5e55" : "#22c55e44",
      cursor: "pointer",
    }} onClick={onClick}>
      <div style={{ fontSize: "10px", color: "#64748b", marginBottom: 2 }}>{spot.id}</div>
      {occ ? (
        <>
          <div style={{ fontSize: "18px" }}>{spot.vehicleType==="Truck"?"🚛":spot.vehicleType==="Bike"?"🏍️":"🚗"}</div>
          <div style={{ fontSize: "9px", color: "#94a3b8", marginTop: 2 }}>{formatDuration(spot.entryTime)}</div>
        </>
      ) : (
        <div style={{ fontSize: "18px", color: "#22c55e66" }}>P</div>
      )}
    </div>
  );
}

const S = {
  root: { background: "#060d1a", minHeight: "100vh", color: "#e2e8f0", fontFamily: "'Courier New', monospace", padding: "0 0 40px" },
  header: { display: "flex", alignItems: "center", gap: 24, padding: "18px 28px", borderBottom: "1px solid #1e293b", background: "#080f20" },
  logo: { display: "flex", alignItems: "center", gap: 12 },
  logoIcon: { fontSize: 32, color: "#38bdf8", lineHeight: 1 },
  logoTitle: { fontSize: 20, fontWeight: 800, letterSpacing: 4, color: "#38bdf8" },
  logoSub: { fontSize: 11, color: "#475569", letterSpacing: 1 },
  searchWrap: { flex: 1, position: "relative" },
  search: { width: "100%", padding: "8px 14px", background: "#0f1c30", border: "1px solid #1e3a5f", borderRadius: 6, color: "#e2e8f0", fontSize: 13, outline: "none", boxSizing: "border-box" },
  searchResult: { position: "absolute", top: "110%", left: 0, right: 0, background: "#0f1c30", border: "1px solid #38bdf8", borderRadius: 6, padding: "8px 12px", fontSize: 13, zIndex: 10, display: "flex", alignItems: "center", gap: 6 },
  smallBtn: { marginLeft: "auto", background: "#1e3a5f", color: "#38bdf8", border: "none", borderRadius: 4, padding: "2px 10px", cursor: "pointer", fontSize: 12 },
  clock: { color: "#38bdf8", fontSize: 18, fontWeight: 700, letterSpacing: 2, minWidth: 80, textAlign: "right" },
  kpiRow: { display: "flex", gap: 12, padding: "16px 28px", borderBottom: "1px solid #1e293b" },
  kpi: { flex: 1, background: "#080f20", border: "1px solid #1e293b", borderRadius: 8, padding: "12px 16px", textAlign: "center" },
  kpiIcon: { fontSize: 20, marginBottom: 4 },
  kpiVal: { fontSize: 22, fontWeight: 800, letterSpacing: 1 },
  kpiLabel: { fontSize: 11, color: "#475569", letterSpacing: 1, marginTop: 2 },
  main: { display: "flex", gap: 16, padding: "16px 28px" },
  mapPanel: { flex: "0 0 520px", background: "#080f20", border: "1px solid #1e293b", borderRadius: 10, padding: 20 },
  floorTabs: { display: "flex", gap: 8, marginBottom: 18 },
  floorTab: { flex: 1, background: "#0c1829", border: "1px solid #1e293b", borderRadius: 6, padding: "8px 6px", cursor: "pointer", color: "#64748b", textAlign: "center" },
  floorTabActive: { border: "1px solid #38bdf8", color: "#38bdf8", background: "#0d2038" },
  floorTabName: { fontSize: 15, fontWeight: 800, letterSpacing: 2 },
  floorTabStat: { height: 3, background: "#1e293b", borderRadius: 2, margin: "5px 0 4px", overflow: "hidden" },
  miniBar: { height: "100%", borderRadius: 2, transition: "width 0.5s" },
  floorTabNum: { fontSize: 10, color: "#475569" },
  spotGrid: { background: "#0a1525", borderRadius: 8, padding: 16 },
  gridLabel: { fontSize: 10, color: "#334155", textAlign: "center", marginBottom: 10, letterSpacing: 1 },
  aisle: { display: "flex", flexDirection: "column", gap: 8 },
  row: { display: "flex", gap: 8, justifyContent: "center" },
  aisleLabel: { textAlign: "center", color: "#334155", fontSize: 11, letterSpacing: 3, padding: "6px 0", borderTop: "1px dashed #1e293b", borderBottom: "1px dashed #1e293b" },
  spotCard: { width: 68, height: 68, border: "1px solid", borderRadius: 6, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", transition: "all 0.2s", userSelect: "none" },
  legend: { display: "flex", gap: 16, marginTop: 16, justifyContent: "center" },
  legendItem: { display: "flex", alignItems: "center", gap: 5, fontSize: 12, color: "#94a3b8" },
  dot: { width: 10, height: 10, borderRadius: 2 },
  sidePanel: { flex: 1, display: "flex", flexDirection: "column", gap: 16 },
  tableCard: { background: "#080f20", border: "1px solid #1e293b", borderRadius: 10, padding: 18 },
  cardTitle: { fontSize: 13, color: "#94a3b8", marginBottom: 12, letterSpacing: 0.5 },
  table: { width: "100%", borderCollapse: "collapse", fontSize: 13 },
  th: { color: "#475569", fontWeight: 600, padding: "6px 10px", textAlign: "left", borderBottom: "1px solid #1e293b", fontSize: 11, letterSpacing: 0.5 },
  td: { padding: "8px 10px", color: "#cbd5e1", verticalAlign: "middle" },
  floorBadge: { background: "#1e3a5f", color: "#38bdf8", borderRadius: 4, padding: "2px 8px", fontSize: 11, fontWeight: 700 },
  typeBadge: { borderRadius: 4, padding: "2px 8px", fontSize: 11, fontWeight: 700 },
  barWrap: { display: "flex", alignItems: "center", gap: 6 },
  bar: { height: 6, borderRadius: 3, minWidth: 4, transition: "width 0.5s" },
  barPct: { fontSize: 11, color: "#64748b", minWidth: 32 },
  logList: { display: "flex", flexDirection: "column", gap: 5, maxHeight: 180, overflowY: "auto" },
  logRow: { display: "flex", alignItems: "center", gap: 8, padding: "5px 0", borderBottom: "1px solid #0f1c30", flexWrap: "wrap" },
  opBadge: { fontSize: 10, fontWeight: 800, padding: "2px 6px", borderRadius: 3, color: "#fff", letterSpacing: 0.5 },
  bottomCard: { margin: "0 28px", background: "#080f20", border: "1px solid #1e293b", borderRadius: 10, padding: 20 },
  exitBtn: { background: "rgba(244,63,94,0.15)", color: "#f43f5e", border: "1px solid #f43f5e44", borderRadius: 5, padding: "4px 10px", cursor: "pointer", fontSize: 12 },
  overlay: { position: "fixed", inset: 0, background: "rgba(0,0,0,0.7)", zIndex: 100, display: "flex", alignItems: "center", justifyContent: "center" },
  modalBox: { background: "#0c1829", border: "1px solid #1e3a5f", borderRadius: 12, padding: 28, minWidth: 380, maxWidth: 460, width: "90%" },
  modalTitle: { fontSize: 18, fontWeight: 800, marginBottom: 8, letterSpacing: 1 },
  sqlHint: { fontSize: 11, color: "#334155", fontFamily: "monospace", background: "#060d1a", padding: "6px 10px", borderRadius: 4, marginBottom: 16 },
  label: { display: "block", fontSize: 11, color: "#64748b", marginBottom: 4, letterSpacing: 0.5 },
  input: { width: "100%", padding: "9px 12px", background: "#060d1a", border: "1px solid #1e3a5f", borderRadius: 6, color: "#e2e8f0", fontSize: 14, marginBottom: 14, boxSizing: "border-box", outline: "none" },
  typeRow: { display: "flex", gap: 8, marginBottom: 20 },
  typeBtn: { flex: 1, padding: "8px 0", background: "#0a1525", border: "1px solid #1e293b", borderRadius: 6, color: "#475569", cursor: "pointer", fontSize: 13, fontWeight: 700 },
  modalActions: { display: "flex", gap: 10 },
  cancelBtn: { flex: 1, padding: "10px 0", background: "transparent", border: "1px solid #1e293b", borderRadius: 6, color: "#475569", cursor: "pointer", fontSize: 13 },
  confirmBtn: { flex: 2, padding: "10px 0", background: "#0d4f2c", border: "1px solid #22c55e", borderRadius: 6, color: "#22c55e", cursor: "pointer", fontSize: 13, fontWeight: 700 },
  exitBtn2: { flex: 2, padding: "10px 0", background: "#4c1019", border: "1px solid #f43f5e", borderRadius: 6, color: "#f43f5e", cursor: "pointer", fontSize: 13, fontWeight: 700 },
  detailRow: { display: "flex", justifyContent: "space-between", padding: "7px 0", borderBottom: "1px solid #1e293b" },
  detailKey: { color: "#475569", fontSize: 13 },
  detailVal: { color: "#e2e8f0", fontSize: 13, fontWeight: 700 },
  toast: { position: "fixed", bottom: 24, right: 24, padding: "12px 20px", borderRadius: 8, border: "1px solid", fontSize: 13, zIndex: 200, maxWidth: 360 },
};

"use client";

import { useState, useCallback } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useToast } from "@/components/ui/Toast";
import { CustomSelect } from "@/components/ui/CustomSelect";

// ─── Tipe data dasar dari API ─────────────────────────────────────────────────

interface WorkerRow {
  id: number;
  name: string;
  phone: string | null;
  address: string | null;
  isActive: boolean;
  projectId: number;
  positionId: number;
  project: { id: number; name: string } | null;
  position: { id: number; name: string; dailyWage: number | null } | null;
}

// ─── Tipe untuk satu entri di dalam grup ─────────────────────────────────────

interface WorkerEntry {
  id: number;           // worker.id — dipakai untuk Edit/Hapus API
  projectId: number;
  projectName: string;
  isActive: boolean;
  phone: string | null;
  address: string | null;
}

// ─── Tipe untuk satu baris tabel (satu orang, banyak proyek) ─────────────────

interface GroupedWorker {
  key: string;          // "nama::positionId" — unik per grup
  name: string;
  positionId: number;
  positionName: string;
  dailyWage: number | null;
  entries: WorkerEntry[]; // satu entry per proyek
}

interface ProjectOption { id: number; name: string; isActive: boolean }
interface PositionOption { id: number; name: string; dailyWage: number | null }

const emptyForm = {
  name: "",
  phone: "",
  address: "",
  project_id: "",
  position_id: "",
  is_active: true,
};

// ─── Fungsi grouping ──────────────────────────────────────────────────────────

function groupWorkers(workers: WorkerRow[]): GroupedWorker[] {
  const map = new Map<string, GroupedWorker>();

  for (const w of workers) {
    // Kunci: nama (lowercase trim) + positionId
    const key = `${w.name.toLowerCase().trim()}::${w.positionId}`;

    if (!map.has(key)) {
      map.set(key, {
        key,
        name: w.name,
        positionId: w.positionId,
        positionName: w.position?.name ?? "-",
        dailyWage: w.position?.dailyWage ?? null,
        entries: [],
      });
    }

    map.get(key)!.entries.push({
      id: w.id,
      projectId: w.projectId,
      projectName: w.project?.name ?? "-",
      isActive: w.isActive,
      phone: w.phone,
      address: w.address,
    });
  }

  return Array.from(map.values());
}

// ─── Komponen utama ───────────────────────────────────────────────────────────

export function PekerjaClient({
  initialWorkers,
  projects,
  positions,
}: {
  initialWorkers: WorkerRow[];
  projects: ProjectOption[];
  positions: PositionOption[];
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const toast = useToast();

  const [workers, setWorkers] = useState(initialWorkers);
  const [selectedProject, setSelectedProject] = useState<string>(searchParams.get("project") ?? "");
  const [searchTerm, setSearchTerm] = useState<string>(searchParams.get("q") ?? "");
  const [filterStatus, setFilterStatus] = useState<string>(searchParams.get("status") ?? "all");

  // ─── URL params ──────────────────────────────────────────────────────────────

  const updateParams = useCallback((updates: Record<string, string>) => {
    const params = new URLSearchParams(searchParams.toString());
    Object.entries(updates).forEach(([key, val]) => {
      if (val && val !== "all") {
        params.set(key, val);
      } else {
        params.delete(key);
      }
    });
    router.replace(`?${params.toString()}`, { scroll: false });
  }, [router, searchParams]);

  function handleSearchChange(val: string) {
    setSearchTerm(val);
    updateParams({ q: val });
  }

  function handleProjectChange(val: string) {
    setSelectedProject(val);
    updateParams({ project: val });
  }

  function handleStatusChange(val: string) {
    setFilterStatus(val);
    updateParams({ status: val });
  }

  // ─── State modal tambah/edit ──────────────────────────────────────────────────

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingWorkerId, setEditingWorkerId] = useState<number | null>(null); // ID spesifik entry
  const [formData, setFormData] = useState(emptyForm);
  const [submitting, setSubmitting] = useState(false);

  // ─── State modal pilih proyek untuk Edit (opsi B) ────────────────────────────

  const [showEditPickModal, setShowEditPickModal] = useState(false);
  const [editPickGroup, setEditPickGroup] = useState<GroupedWorker | null>(null);

  // ─── State modal pilih proyek untuk Hapus (opsi A) ───────────────────────────

  const [showDeletePickModal, setShowDeletePickModal] = useState(false);
  const [deletePickGroup, setDeletePickGroup] = useState<GroupedWorker | null>(null);
  const [deleteId, setDeleteId] = useState<number | null>(null);

  // ─── State modal warning duplikasi ───────────────────────────────────────────

  const [showDuplicateWarning, setShowDuplicateWarning] = useState(false);
  const [duplicateWorkerName, setDuplicateWorkerName] = useState("");
  const [pendingSubmitData, setPendingSubmitData] = useState<{
    name: string;
    phone: string | null;
    address: string | null;
    project_id: number;
    position_id: number;
    is_active: boolean;
  } | null>(null);

  // ─── Buka modal Tambah ────────────────────────────────────────────────────────

  function openAddModal() {
    setEditingWorkerId(null);
    setFormData({
      name: "",
      phone: "",
      address: "",
      position_id: positions.length > 0 ? String(positions[0].id) : "",
      project_id: selectedProject || (projects.length > 0 ? String(projects[0].id) : ""),
      is_active: true,
    });
    setIsModalOpen(true);
  }

  // ─── Buka modal Edit — lewat worker.id spesifik ──────────────────────────────

  function openEditModalById(workerId: number) {
    const worker = workers.find((w) => w.id === workerId);
    if (!worker) return;

    setEditingWorkerId(workerId);
    setFormData({
      name: worker.name,
      phone: worker.phone ?? "",
      address: worker.address ?? "",
      position_id: worker.positionId ? String(worker.positionId) : "",
      project_id: worker.projectId ? String(worker.projectId) : "",
      is_active: worker.isActive,
    });
    setShowEditPickModal(false);
    setIsModalOpen(true);
  }

  // ─── Buka modal pilih proyek untuk Edit ──────────────────────────────────────

  function openEditPickModal(group: GroupedWorker) {
    // Jika grup hanya punya 1 entry, langsung buka edit tanpa perlu pilih
    if (group.entries.length === 1) {
      openEditModalById(group.entries[0].id);
      return;
    }
    setEditPickGroup(group);
    setShowEditPickModal(true);
  }

  // ─── Buka modal pilih proyek untuk Hapus ─────────────────────────────────────

  function openDeletePickModal(group: GroupedWorker) {
    // Jika grup hanya punya 1 entry, langsung konfirmasi hapus
    if (group.entries.length === 1) {
      handleDeleteById(group.entries[0].id, group.name, group.entries[0].projectName);
      return;
    }
    setDeletePickGroup(group);
    setShowDeletePickModal(true);
  }

  // ─── Hapus berdasarkan worker.id spesifik ────────────────────────────────────

  async function handleDeleteById(id: number, name: string, projectName: string) {
    if (!window.confirm(`Hapus "${name}" dari proyek "${projectName}"? Riwayat absensi di proyek ini akan ikut terhapus.`)) return;

    setDeleteId(id);
    setShowDeletePickModal(false);
    try {
      const res = await fetch(`/api/workers/${id}`, { method: "DELETE" });
      if (!res.ok) { toast.error("Gagal menghapus pekerja"); return; }
      setWorkers((prev) => prev.filter((w) => w.id !== id));
      toast.success(`"${name}" berhasil dihapus dari proyek "${projectName}".`);
      router.refresh();
    } catch {
      toast.error("Tidak dapat terhubung ke server");
    } finally {
      setDeleteId(null);
    }
  }

  // ─── Submit form tambah/edit ──────────────────────────────────────────────────

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();

    // Cek duplikasi hanya saat tambah baru
    if (!editingWorkerId) {
      const isDuplicate = workers.some(
        (w) =>
          w.name.toLowerCase().trim() === formData.name.toLowerCase().trim() &&
          String(w.projectId) === formData.project_id
      );

      if (isDuplicate) {
        setDuplicateWorkerName(formData.name);
        setShowDuplicateWarning(true);
        setPendingSubmitData({
          name: formData.name,
          phone: formData.phone || null,
          address: formData.address || null,
          project_id: Number(formData.project_id),
          position_id: Number(formData.position_id),
          is_active: formData.is_active,
        });
        return;
      }
    }

    await performSubmit({
      name: formData.name,
      phone: formData.phone || null,
      address: formData.address || null,
      project_id: Number(formData.project_id),
      position_id: Number(formData.position_id),
      is_active: formData.is_active,
    });
  }

  async function performSubmit(payload: {
    name: string;
    phone: string | null;
    address: string | null;
    project_id: number;
    position_id: number;
    is_active: boolean;
  }) {
    setSubmitting(true);
    try {
      // editingWorkerId = ID spesifik entry yang diedit
      const url = editingWorkerId ? `/api/workers/${editingWorkerId}` : "/api/workers";
      const method = editingWorkerId ? "PUT" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        toast.error(err.error || "Gagal menyimpan pekerja");
        return;
      }

      const { data } = await res.json();
      setIsModalOpen(false);
      setShowDuplicateWarning(false);

      if (editingWorkerId) {
        // Update hanya entry yang diedit — entry lain di grup tidak tersentuh
        setWorkers((prev) => prev.map((w) => (w.id === editingWorkerId ? data : w)));
        toast.success(`Data "${payload.name}" berhasil diperbarui.`);
      } else {
        setWorkers((prev) => [...prev, data]);
        toast.success(`"${payload.name}" berhasil ditambahkan.`);
      }
      router.refresh();
    } catch {
      toast.error("Gagal menyimpan pekerja");
    } finally {
      setSubmitting(false);
    }
  }

  function handleConfirmDuplicate() {
    if (pendingSubmitData) performSubmit(pendingSubmitData);
  }

  function handleCancelDuplicate() {
    setShowDuplicateWarning(false);
    setPendingSubmitData(null);
    setDuplicateWorkerName("");
  }

  // ─── Grouping + filter ────────────────────────────────────────────────────────

  const allGroups = groupWorkers(workers);

  const displayGroups = allGroups
    // Filter opsi A: sembunyikan grup jika tidak ada entry di proyek yang dipilih
    .map((group) => {
      if (!selectedProject) return group;
      const filtered = group.entries.filter((e) => String(e.projectId) === selectedProject);
      if (filtered.length === 0) return null;
      return { ...group, entries: filtered };
    })
    .filter((g): g is GroupedWorker => g !== null)
    // Filter status
    .filter((group) => {
      if (filterStatus === "all") return true;
      return group.entries.some((e) =>
        filterStatus === "active" ? e.isActive : !e.isActive
      );
    })
    // Filter pencarian: nama atau jabatan
    .filter((group) =>
      searchTerm === "" ||
      group.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      group.positionName.toLowerCase().includes(searchTerm.toLowerCase())
    );

  const totalWorkerCount = workers.length;

  // ─── Render ───────────────────────────────────────────────────────────────────

  return (
    <div className="page-container">
      {/* ── Toolbar ── */}
      <div className="page-toolbar">
        <div className="page-toolbar-left">
          <CustomSelect
            value={selectedProject}
            onChange={handleProjectChange}
            placeholder="Semua Proyek..."
            style={{ minWidth: "200px" }}
            options={[
              { value: "", label: "Semua Proyek..." },
              ...projects.map((p) => ({ value: p.id, label: p.name })),
            ]}
          />
          <CustomSelect
            value={filterStatus}
            onChange={handleStatusChange}
            style={{ minWidth: "140px" }}
            options={[
              { value: "all", label: "Semua Status" },
              { value: "active", label: "Aktif" },
              { value: "inactive", label: "Nonaktif" },
            ]}
          />
        </div>
        <div className="page-toolbar-right">
          <div style={{ position: "relative" }}>
            <svg
              width="15" height="15" fill="none" stroke="currentColor" viewBox="0 0 24 24"
              style={{ position: "absolute", left: "10px", top: "50%", transform: "translateY(-50%)", color: "var(--text-muted)", pointerEvents: "none" }}
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
            <input
              type="text"
              placeholder="Cari nama / jabatan..."
              value={searchTerm}
              onChange={(e) => handleSearchChange(e.target.value)}
              style={{
                paddingLeft: "32px",
                paddingRight: searchTerm ? "32px" : "12px",
                paddingTop: "9px",
                paddingBottom: "9px",
                border: "1px solid var(--border-color)",
                borderRadius: "8px",
                fontSize: "14px",
                width: "200px",
                backgroundColor: "var(--card-bg)",
                color: "var(--text-primary)",
                outline: "none",
                transition: "border-color 0.2s",
              }}
              onFocus={(e) => (e.target.style.borderColor = "var(--accent-color)")}
              onBlur={(e) => (e.target.style.borderColor = "var(--border-color)")}
            />
            {searchTerm && (
              <button
                onClick={() => handleSearchChange("")}
                style={{ position: "absolute", right: "8px", top: "50%", transform: "translateY(-50%)", background: "none", border: "none", cursor: "pointer", color: "var(--text-muted)", padding: "2px", display: "flex", alignItems: "center" }}
              >
                <svg width="14" height="14" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            )}
          </div>
          <button
            className="btn-primary"
            style={{ padding: "10px 20px", borderRadius: "8px", display: "flex", alignItems: "center", gap: "8px" }}
            onClick={openAddModal}
          >
            <svg width="18" height="18" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75}
                d="M18 9v3m0 0v3m0-3h3m-3 0h-3m-2-5a4 4 0 11-8 0 4 4 0 018 0zM3 20a6 6 0 0112 0v1H3v-1z" />
            </svg>
            <span>Tambah Pekerja</span>
          </button>
        </div>
      </div>

      {/* ── Filter stats ── */}
      {(searchTerm || filterStatus !== "all" || selectedProject) && (
        <div style={{ marginBottom: "8px", fontSize: "13px", color: "var(--text-muted)", paddingLeft: "2px" }}>
          Menampilkan <strong>{displayGroups.length}</strong> pekerja
          {selectedProject || filterStatus !== "all" || searchTerm
            ? ` dari ${allGroups.length} total`
            : ""}
          {" "}({totalWorkerCount} entri proyek)
        </div>
      )}

      {/* ── Tabel ── */}
      <div className="card" style={{ padding: "0" }}>
        <div className="table-container">
          <table className="table" style={{ minWidth: "600px" }}>
            <thead>
              <tr>
                <th style={{ width: "48px", textAlign: "center" }}>No</th>
                <th>Nama Pekerja</th>
                <th>Jabatan</th>
                <th>Proyek</th>
                <th>Status</th>
                <th>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {displayGroups.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ textAlign: "center", padding: "24px" }}>
                    {workers.length === 0
                      ? "Belum ada data pekerja. Silakan tambahkan pekerja baru."
                      : searchTerm
                      ? `Tidak ada pekerja dengan nama "${searchTerm}".`
                      : "Tidak ada pekerja yang sesuai filter."}
                  </td>
                </tr>
              ) : (
                displayGroups.map((group, index) => (
                  <tr key={group.key}>
                    <td style={{ textAlign: "center", color: "var(--text-muted)", fontSize: "13px" }}>
                      {index + 1}
                    </td>

                    {/* Nama + No HP representatif (dari entry pertama) */}
                    <td>
                      <div style={{ fontWeight: 600, fontSize: "14px", color: "var(--text-main)" }}>
                        {group.name}
                      </div>
                      <div style={{ fontSize: "12px", color: "var(--text-muted)", marginTop: "4px" }}>
                        {group.entries[0].phone || "No HP tidak tersedia"}
                      </div>
                    </td>

                    {/* Jabatan */}
                    <td style={{ color: "var(--text-muted)" }}>
                      {group.positionName}
                    </td>

                    {/* Daftar proyek sebagai badge */}
                    <td>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: "4px" }}>
                        {group.entries.map((entry) => (
                          <span
                            key={entry.id}
                            style={{
                              fontSize: "11px",
                              padding: "2px 8px",
                              borderRadius: "4px",
                              background: "#f1f5f9",
                              color: "#475569",
                              border: "1px solid #e2e8f0",
                              whiteSpace: "nowrap",
                            }}
                          >
                            {entry.projectName}
                          </span>
                        ))}
                      </div>
                    </td>

                    {/* Status: aktif jika semua aktif, sebagian jika campuran */}
                    <td>
                      {group.entries.every((e) => e.isActive) ? (
                        <span className="badge" style={{ backgroundColor: "#dcfce7", color: "#166534" }}>Aktif</span>
                      ) : group.entries.every((e) => !e.isActive) ? (
                        <span className="badge" style={{ backgroundColor: "#fee2e2", color: "#991b1b" }}>Nonaktif</span>
                      ) : (
                        <span className="badge" style={{ backgroundColor: "#fef9c3", color: "#854d0e" }}>Sebagian Aktif</span>
                      )}
                    </td>

                    {/* Aksi */}
                    <td>
                      <div style={{ display: "flex", gap: "8px" }}>
                        {/* Edit — buka modal pilih proyek */}
                        <button
                          style={{ color: "var(--text-muted)" }}
                          title={group.entries.length === 1 ? "Edit" : "Pilih proyek untuk diedit"}
                          onClick={() => openEditPickModal(group)}
                        >
                          <svg width="18" height="18" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75}
                              d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                          </svg>
                        </button>

                        {/* Hapus — buka modal pilih proyek */}
                        <button
                          style={{ color: "var(--danger)" }}
                          title={group.entries.length === 1 ? "Hapus" : "Pilih proyek untuk dihapus"}
                          disabled={deleteId !== null}
                          onClick={() => openDeletePickModal(group)}
                        >
                          <svg width="18" height="18" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75}
                              d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                          </svg>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ── Modal Pilih Proyek untuk Edit (opsi B) ── */}
      {showEditPickModal && editPickGroup && (
        <div className="modal-overlay">
          <div className="modal-content" style={{ maxWidth: "420px" }}>
            <div className="modal-header">
              <h2>Edit Pekerja di Proyek</h2>
              <button onClick={() => setShowEditPickModal(false)} style={{ color: "var(--text-muted)" }}>
                <svg width="20" height="20" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            <div className="modal-body">
              <p style={{ fontSize: "14px", color: "var(--text-muted)", margin: 0 }}>
                Pilih proyek yang ingin diedit untuk pekerja{" "}
                <strong style={{ color: "var(--text-main)" }}>{editPickGroup.name}</strong>:
              </p>
              <div style={{ display: "flex", flexDirection: "column", gap: "8px", marginTop: "4px" }}>
                {editPickGroup.entries.map((entry) => (
                  <button
                    key={entry.id}
                    onClick={() => openEditModalById(entry.id)}
                    style={{
                      padding: "12px 16px",
                      border: "1px solid var(--border-color)",
                      borderRadius: "8px",
                      background: "var(--card-bg)",
                      cursor: "pointer",
                      textAlign: "left",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      fontSize: "14px",
                      fontWeight: 500,
                      color: "var(--text-main)",
                      transition: "all 0.15s",
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.borderColor = "var(--accent-color)";
                      e.currentTarget.style.background = "#f8fafc";
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.borderColor = "var(--border-color)";
                      e.currentTarget.style.background = "var(--card-bg)";
                    }}
                  >
                    <span>{entry.projectName}</span>
                    <svg width="16" height="16" fill="none" stroke="currentColor" viewBox="0 0 24 24" style={{ color: "var(--text-muted)" }}>
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                    </svg>
                  </button>
                ))}
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn-secondary" onClick={() => setShowEditPickModal(false)}>
                Batal
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Modal Pilih Proyek untuk Hapus (opsi A) ── */}
      {showDeletePickModal && deletePickGroup && (
        <div className="modal-overlay">
          <div className="modal-content" style={{ maxWidth: "420px" }}>
            <div className="modal-header">
              <h2>Hapus Pekerja dari Proyek</h2>
              <button onClick={() => setShowDeletePickModal(false)} style={{ color: "var(--text-muted)" }}>
                <svg width="20" height="20" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            <div className="modal-body">
              <p style={{ fontSize: "14px", color: "var(--text-muted)", margin: 0 }}>
                Pilih proyek yang ingin dihapus untuk pekerja{" "}
                <strong style={{ color: "var(--text-main)" }}>{deletePickGroup.name}</strong>:
              </p>
              <div style={{ display: "flex", flexDirection: "column", gap: "8px", marginTop: "4px" }}>
                {deletePickGroup.entries.map((entry) => (
                  <button
                    key={entry.id}
                    onClick={() => handleDeleteById(entry.id, deletePickGroup.name, entry.projectName)}
                    style={{
                      padding: "12px 16px",
                      border: "1px solid #fecaca",
                      borderRadius: "8px",
                      background: "#fff",
                      cursor: "pointer",
                      textAlign: "left",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      fontSize: "14px",
                      fontWeight: 500,
                      color: "#dc2626",
                      transition: "all 0.15s",
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.background = "#fee2e2";
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.background = "#fff";
                    }}
                  >
                    <span>{entry.projectName}</span>
                    <svg width="16" height="16" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75}
                        d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                    </svg>
                  </button>
                ))}
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn-secondary" onClick={() => setShowDeletePickModal(false)}>
                Batal
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Modal Tambah / Edit ── */}
      {isModalOpen && (
        <div className="modal-overlay">
          <div className="modal-content">
            <div className="modal-header">
              <h2>{editingWorkerId ? "Edit Pekerja" : "Tambah Pekerja Baru"}</h2>
              <button onClick={() => setIsModalOpen(false)} style={{ color: "var(--text-muted)" }}>
                <svg width="20" height="20" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <form onSubmit={handleSubmit}>
              <div className="modal-body">
                <div className="form-group">
                  <label>Nama Pekerja</label>
                  <input
                    type="text"
                    className="input-field"
                    required
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  />
                </div>

                <div style={{ display: "flex", gap: "16px" }}>
                  <div className="form-group" style={{ flex: 1 }}>
                    <label>No HP (Opsional)</label>
                    <input
                      type="text"
                      className="input-field"
                      value={formData.phone}
                      onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                    />
                  </div>
                  <div className="form-group" style={{ flex: 1 }}>
                    <label>Jabatan</label>
                    <CustomSelect
                      value={formData.position_id}
                      onChange={(val) => setFormData({ ...formData, position_id: val })}
                      placeholder="Pilih Jabatan..."
                      options={[
                        { value: "", label: "Pilih Jabatan..." },
                        ...positions.map((p) => ({ value: p.id, label: p.name })),
                      ]}
                    />
                  </div>
                </div>

                <div className="form-group">
                  <label>Penugasan Proyek</label>
                  <CustomSelect
                    value={formData.project_id}
                    onChange={(val) => setFormData({ ...formData, project_id: val })}
                    placeholder="Pilih Proyek..."
                    options={[
                      { value: "", label: "Pilih Proyek..." },
                      ...projects.map((p) => ({ value: p.id, label: p.name })),
                    ]}
                  />
                </div>

                <div className="form-group">
                  <label>Status</label>
                  <CustomSelect
                    value={formData.is_active ? "true" : "false"}
                    onChange={(val) => setFormData({ ...formData, is_active: val === "true" })}
                    options={[
                      { value: "true", label: "Aktif" },
                      { value: "false", label: "Nonaktif" },
                    ]}
                  />
                </div>
              </div>

              <div className="modal-footer">
                <button type="button" className="btn-secondary" onClick={() => setIsModalOpen(false)}>
                  Batal
                </button>
                <button type="submit" className="btn-primary" disabled={submitting}>
                  {submitting ? "Menyimpan..." : "Simpan"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Modal Warning Duplikasi ── */}
      {showDuplicateWarning && (
        <div className="modal-overlay" style={{ zIndex: 1001 }}>
          <div className="modal-content" style={{ maxWidth: "480px" }}>
            <div className="modal-header" style={{ borderBottom: "none", paddingBottom: "8px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                <div style={{ width: "40px", height: "40px", borderRadius: "50%", backgroundColor: "#fef3c7", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                  <svg width="24" height="24" fill="none" stroke="#f59e0b" viewBox="0 0 24 24" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                  </svg>
                </div>
                <h2 style={{ margin: 0, fontSize: "18px", fontWeight: 700 }}>⚠️ Pekerja Sudah Terdaftar</h2>
              </div>
            </div>
            <div className="modal-body" style={{ paddingTop: "16px" }}>
              <p style={{ margin: 0, fontSize: "14px", lineHeight: "1.6", color: "var(--text-muted)" }}>
                <strong style={{ color: "var(--text-primary)" }}>{duplicateWorkerName}</strong> sudah terdaftar di proyek ini.
                <br />Apakah kamu tetap ingin menambahkan?
              </p>
            </div>
            <div className="modal-footer" style={{ gap: "12px" }}>
              <button type="button" className="btn-secondary" onClick={handleCancelDuplicate} style={{ flex: 1 }}>
                Batal
              </button>
              <button
                type="button"
                className="btn-primary"
                onClick={handleConfirmDuplicate}
                disabled={submitting}
                style={{ flex: 1, backgroundColor: "#f59e0b", borderColor: "#f59e0b" }}
                onMouseEnter={(e) => { if (!submitting) { e.currentTarget.style.backgroundColor = "#d97706"; } }}
                onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = "#f59e0b"; }}
              >
                {submitting ? "Menyimpan..." : "Tetap Tambahkan"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

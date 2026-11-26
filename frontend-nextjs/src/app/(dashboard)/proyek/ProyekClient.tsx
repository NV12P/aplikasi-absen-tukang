"use client";

import { useState, useCallback } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useToast } from "@/components/ui/Toast";
import { CustomSelect } from "@/components/ui/CustomSelect";

interface ProjectRow {
  id: number;
  name: string;
  location: string;
  description: string | null;
  startDate: string | null;
  endDate: string | null;
  isActive: boolean;
  isArchived: boolean;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

interface AddForm {
  name: string;
  location: string;
  description: string;
  is_active: boolean;
}

interface EditForm {
  name: string;
  location: string;
  description: string;
  start_date: string;
  end_date: string;
  is_active: boolean;
}

const emptyAddForm: AddForm = {
  name: "",
  location: "",
  description: "",
  is_active: true,
};

export function ProyekClient({ initialProjects }: { initialProjects: ProjectRow[] }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const toast = useToast();
  const [projects, setProjects] = useState(initialProjects);
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [searchTerm, setSearchTerm] = useState<string>(searchParams.get("q") ?? "");
  const [filterStatus, setFilterStatus] = useState<string>(searchParams.get("status") ?? "all");

  // ─── Tab: active | archived ───────────────────────────────────────────────
  const [activeTab, setActiveTab] = useState<"active" | "archived">("active");

  // ─── Archive state ────────────────────────────────────────────────────────
  const [archiveId, setArchiveId] = useState<number | null>(null);
  const [archiveName, setArchiveName] = useState<string>("");
  const [showArchiveConfirm, setShowArchiveConfirm] = useState(false);
  const [archiveLoading, setArchiveLoading] = useState(false);

  // ─── Restore state ────────────────────────────────────────────────────────
  const [restoreId, setRestoreId] = useState<number | null>(null);
  const [restoreName, setRestoreName] = useState<string>("");
  const [showRestoreConfirm, setShowRestoreConfirm] = useState(false);
  const [restoreLoading, setRestoreLoading] = useState(false);

  // Update URL params tanpa reload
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

  function handleStatusChange(val: string) {
    setFilterStatus(val);
    updateParams({ status: val });
  }

  // ─── Modal Tambah State ──────────────────────────────────────────────────
  const [showAddModal, setShowAddModal] = useState(false);
  const [addForm, setAddForm] = useState<AddForm>(emptyAddForm);
  const [addLoading, setAddLoading] = useState(false);

  // ─── Modal Edit State ────────────────────────────────────────────────────
  const [showEditModal, setShowEditModal] = useState(false);
  const [editId, setEditId] = useState<number | null>(null);
  const [editForm, setEditForm] = useState<EditForm>({
    name: "",
    location: "",
    description: "",
    start_date: "",
    end_date: "",
    is_active: true,
  });
  const [editLoading, setEditLoading] = useState(false);

  const currentYear = new Date().getFullYear();

  // Data aktif (non-archived)
  const activeProjects = projects.filter((p) => !p.isArchived);
  const archivedProjects = projects.filter((p) => p.isArchived);
  const activeCount = activeProjects.filter((p) => p.isActive).length;
  const completedCount = activeProjects.filter((p) => !p.isActive).length;

  function fmtDate(dateStr: string | null): string {
    if (!dateStr) return "-";
    const [y, m, d] = dateStr.split("-");
    return `${d}/${m}/${y}`;
  }

  function fmtDateTime(dateStr: string | null): string {
    if (!dateStr) return "-";
    const d = new Date(dateStr);
    return d.toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric" });
  }

  // ─── Handlers Tambah ─────────────────────────────────────────────────────
  function openAddModal() {
    setAddForm({ name: "", location: "", description: "", is_active: true });
    setShowAddModal(true);
  }

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    setAddLoading(true);
    try {
      const res = await fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: addForm.name,
          location: addForm.location,
          description: addForm.description || null,
          is_active: addForm.is_active,
        }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        toast.error(typeof err?.error === "string" ? err.error : "Gagal menambahkan proyek");
        return;
      }

      const { data } = await res.json();
      const normalized: ProjectRow = {
        id: data.id,
        name: data.name,
        location: data.location,
        description: data.description,
        startDate: data.start_date ? String(data.start_date).split("T")[0] : null,
        endDate: data.end_date ? String(data.end_date).split("T")[0] : null,
        isActive: data.is_active,
        isArchived: false,
        archivedAt: null,
        createdAt: data.created_at ? String(data.created_at) : "",
        updatedAt: data.updated_at ? String(data.updated_at) : "",
      };
      setProjects((prev) => [normalized, ...prev]);
      setShowAddModal(false);
      toast.success(`Proyek "${addForm.name}" berhasil ditambahkan.`);
      router.refresh();
    } catch {
      toast.error("Tidak dapat terhubung ke server");
    } finally {
      setAddLoading(false);
    }
  }

  // ─── Handlers Edit ────────────────────────────────────────────────────────
  function openEditModal(p: ProjectRow) {
    setEditId(p.id);
    setEditForm({
      name: p.name,
      location: p.location,
      description: p.description ?? "",
      start_date: p.startDate ?? "",
      end_date: p.endDate ?? "",
      is_active: p.isActive,
    });
    setShowEditModal(true);
  }

  async function handleEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editId) return;
    setEditLoading(true);
    try {
      const res = await fetch(`/api/projects/${editId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: editForm.name,
          location: editForm.location,
          description: editForm.description || null,
          ...(editForm.end_date
            ? { end_date: editForm.end_date }
            : editForm.is_active
            ? { end_date: null }
            : {}),
          is_active: editForm.is_active,
        }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        toast.error(typeof err?.error === "string" ? err.error : "Gagal menyimpan perubahan");
        return;
      }

      const { data } = await res.json();
      const normalized: ProjectRow = {
        id: data.id,
        name: data.name,
        location: data.location,
        description: data.description,
        startDate: data.start_date ? String(data.start_date).split("T")[0] : null,
        endDate: data.end_date ? String(data.end_date).split("T")[0] : null,
        isActive: data.is_active,
        isArchived: data.is_archived ?? false,
        archivedAt: data.archived_at ?? null,
        createdAt: data.created_at ? String(data.created_at) : "",
        updatedAt: data.updated_at ? String(data.updated_at) : "",
      };

      setProjects((prev) => prev.map((p) => (p.id === editId ? normalized : p)));
      setShowEditModal(false);
      toast.success(`Proyek "${editForm.name}" berhasil diperbarui.`);
      router.refresh();
    } catch {
      toast.error("Tidak dapat terhubung ke server");
    } finally {
      setEditLoading(false);
    }
  }

  // ─── Handlers Hapus ───────────────────────────────────────────────────────
  async function handleDelete(id: number, name: string) {
    if (!window.confirm(`Apakah Anda yakin ingin menghapus proyek "${name}"? Data yang dihapus tidak dapat dikembalikan.`)) {
      return;
    }
    setDeleteId(id);
    try {
      const res = await fetch(`/api/projects/${id}`, { method: "DELETE" });
      if (!res.ok) {
        toast.error("Gagal menghapus proyek");
        return;
      }
      setProjects((prev) => prev.filter((p) => p.id !== id));
      toast.success(`Proyek "${name}" berhasil dihapus.`);
      router.refresh();
    } catch {
      toast.error("Tidak dapat terhubung ke server");
    } finally {
      setDeleteId(null);
    }
  }

  // ─── Handlers Archive ─────────────────────────────────────────────────────
  function openArchiveConfirm(id: number, name: string) {
    setArchiveId(id);
    setArchiveName(name);
    setShowArchiveConfirm(true);
  }

  async function handleArchive() {
    if (!archiveId) return;
    setArchiveLoading(true);
    try {
      const res = await fetch(`/api/projects/${archiveId}/archive`, { method: "PATCH" });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        toast.error(typeof err?.error === "string" ? err.error : "Gagal mengarsipkan proyek");
        return;
      }
      setProjects((prev) =>
        prev.map((p) =>
          p.id === archiveId
            ? { ...p, isArchived: true, archivedAt: new Date().toISOString() }
            : p
        )
      );
      setShowArchiveConfirm(false);
      toast.success(`Proyek "${archiveName}" berhasil diarsipkan.`);
      router.refresh();
    } catch {
      toast.error("Tidak dapat terhubung ke server");
    } finally {
      setArchiveLoading(false);
    }
  }

  // ─── Handlers Restore ─────────────────────────────────────────────────────
  function openRestoreConfirm(id: number, name: string) {
    setRestoreId(id);
    setRestoreName(name);
    setShowRestoreConfirm(true);
  }

  async function handleRestore() {
    if (!restoreId) return;
    setRestoreLoading(true);
    try {
      const res = await fetch(`/api/projects/${restoreId}/restore`, { method: "PATCH" });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        toast.error(typeof err?.error === "string" ? err.error : "Gagal memulihkan proyek");
        return;
      }
      setProjects((prev) =>
        prev.map((p) =>
          p.id === restoreId
            ? { ...p, isArchived: false, archivedAt: null }
            : p
        )
      );
      setShowRestoreConfirm(false);
      toast.success(`Proyek "${restoreName}" berhasil dipulihkan ke daftar aktif.`);
      router.refresh();
    } catch {
      toast.error("Tidak dapat terhubung ke server");
    } finally {
      setRestoreLoading(false);
    }
  }

  // ─── Badge Status ─────────────────────────────────────────────────────────
  const getStatusBadge = (project: ProjectRow) => {
    if (!project.isActive) {
      return <span className="badge" style={{ backgroundColor: "#e2e8f0", color: "#475569" }}>Selesai</span>;
    }
    return <span className="badge" style={{ backgroundColor: "#dcfce7", color: "#166534" }}>Aktif</span>;
  };

  // ─── Filter proyek aktif (non-archived) ───────────────────────────────────
  const displayActiveProjects = activeProjects
    .filter((p) => filterStatus === "all" || (filterStatus === "active" ? p.isActive : !p.isActive))
    .filter((p) =>
      searchTerm === "" ||
      p.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      p.location.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (p.description && p.description.toLowerCase().includes(searchTerm.toLowerCase()))
    );

  // ─── Filter proyek arsip ───────────────────────────────────────────────────
  const displayArchivedProjects = archivedProjects.filter((p) =>
    searchTerm === "" ||
    p.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    p.location.toLowerCase().includes(searchTerm.toLowerCase()) ||
    (p.description && p.description.toLowerCase().includes(searchTerm.toLowerCase()))
  );

  return (
    <div className="page-container">
      {/* ── Toolbar ── */}
      <div className="page-toolbar">
        <div className="page-toolbar-left">
          <div style={{ display: "flex", gap: "20px" }}>
            <div>
              <div style={{ fontSize: "24px", fontWeight: 700 }}>{activeCount}</div>
              <div style={{ fontSize: "13px", color: "var(--text-muted)" }}>Proyek Aktif</div>
            </div>
            <div>
              <div style={{ fontSize: "24px", fontWeight: 700 }}>{completedCount}</div>
              <div style={{ fontSize: "13px", color: "var(--text-muted)" }}>Proyek Selesai</div>
            </div>
            <div>
              <div style={{ fontSize: "24px", fontWeight: 700 }}>{archivedProjects.length}</div>
              <div style={{ fontSize: "13px", color: "var(--text-muted)" }}>Diarsipkan</div>
            </div>
          </div>
        </div>
        <div className="page-toolbar-right">
          {/* Filter Status — hanya tampil di tab aktif */}
          {activeTab === "active" && (
            <CustomSelect
              value={filterStatus}
              onChange={handleStatusChange}
              style={{ minWidth: "150px" }}
              options={[
                { value: "all", label: "Semua Status" },
                { value: "active", label: "Aktif" },
                { value: "inactive", label: "Selesai" },
              ]}
            />
          )}

          {/* Search */}
          <div style={{ position: "relative" }}>
            <svg
              width="15" height="15" fill="none" stroke="currentColor" viewBox="0 0 24 24"
              style={{ position: "absolute", left: "10px", top: "50%", transform: "translateY(-50%)", color: "var(--text-muted)", pointerEvents: "none" }}
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
            <input
              type="text"
              placeholder="Cari nama / lokasi..."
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

          {activeTab === "active" && (
            <button className="btn-primary" style={{ padding: "10px 20px", borderRadius: "8px" }} onClick={openAddModal}>
              + Tambah Proyek Baru
            </button>
          )}
        </div>
      </div>

      {/* ── Tab: Proyek Aktif / Proyek Arsip ── */}
      <div style={{ display: "flex", gap: "0", marginBottom: "16px", borderBottom: "2px solid var(--border-color)" }}>
        <button
          onClick={() => setActiveTab("active")}
          style={{
            padding: "10px 20px",
            fontSize: "14px",
            fontWeight: activeTab === "active" ? 700 : 400,
            color: activeTab === "active" ? "var(--accent-color)" : "var(--text-muted)",
            background: "none",
            border: "none",
            borderBottom: activeTab === "active" ? "2px solid var(--accent-color)" : "2px solid transparent",
            marginBottom: "-2px",
            cursor: "pointer",
            transition: "all 0.2s",
          }}
        >
          Proyek Aktif
          <span style={{
            marginLeft: "8px",
            background: activeTab === "active" ? "var(--accent-color)" : "#e2e8f0",
            color: activeTab === "active" ? "#fff" : "#64748b",
            fontSize: "11px",
            fontWeight: 600,
            padding: "1px 7px",
            borderRadius: "999px",
          }}>
            {activeProjects.length}
          </span>
        </button>
        <button
          onClick={() => setActiveTab("archived")}
          style={{
            padding: "10px 20px",
            fontSize: "14px",
            fontWeight: activeTab === "archived" ? 700 : 400,
            color: activeTab === "archived" ? "var(--accent-color)" : "var(--text-muted)",
            background: "none",
            border: "none",
            borderBottom: activeTab === "archived" ? "2px solid var(--accent-color)" : "2px solid transparent",
            marginBottom: "-2px",
            cursor: "pointer",
            transition: "all 0.2s",
          }}
        >
          Proyek Arsip
          <span style={{
            marginLeft: "8px",
            background: activeTab === "archived" ? "var(--accent-color)" : "#e2e8f0",
            color: activeTab === "archived" ? "#fff" : "#64748b",
            fontSize: "11px",
            fontWeight: 600,
            padding: "1px 7px",
            borderRadius: "999px",
          }}>
            {archivedProjects.length}
          </span>
        </button>
      </div>

      {/* ── Tabel Proyek Aktif ── */}
      {activeTab === "active" && (
        <>
          {(searchTerm || filterStatus !== "all") && (
            <div style={{ marginBottom: "8px", fontSize: "13px", color: "var(--text-muted)", paddingLeft: "2px" }}>
              Menampilkan <strong>{displayActiveProjects.length}</strong> dari <strong>{activeProjects.length}</strong> proyek
              {displayActiveProjects.length === 0 && (
                <span style={{ color: "var(--danger)", marginLeft: "4px" }}>— tidak ditemukan</span>
              )}
            </div>
          )}
          <div className="card" style={{ padding: "0" }}>
            <div className="table-container">
              <table className="table" style={{ minWidth: "650px" }}>
                <thead>
                  <tr>
                    <th>Nama Proyek</th>
                    <th>Lokasi</th>
                    <th>Deskripsi</th>
                    <th>Tgl Mulai</th>
                    <th>Tgl Selesai</th>
                    <th>Status</th>
                    <th>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {displayActiveProjects.length === 0 ? (
                    <tr>
                      <td colSpan={7} style={{ textAlign: "center", padding: "24px" }}>
                        {activeProjects.length === 0
                          ? "Belum ada data proyek. Silakan tambahkan proyek baru."
                          : searchTerm
                          ? `Tidak ada proyek dengan nama "${searchTerm}".`
                          : "Tidak ada proyek yang sesuai filter."}
                      </td>
                    </tr>
                  ) : (
                    displayActiveProjects.map((project) => (
                      <tr key={project.id}>
                        <td>
                          <div style={{ fontWeight: 600, fontSize: "14px", color: "var(--text-main)" }}>{project.name}</div>
                          <div style={{ fontSize: "12px", color: "var(--text-muted)", marginTop: "4px" }}>
                            ID: PROJ-{currentYear}-{String(project.id).padStart(3, "0")}
                          </div>
                        </td>
                        <td style={{ color: "var(--text-muted)" }}>{project.location}</td>
                        <td style={{ color: "var(--text-muted)", maxWidth: "200px" }}>
                          <span className="truncate block" title={project.description ?? undefined}>
                            {project.description || <span style={{ color: "var(--text-light)", fontStyle: "italic" }}>-</span>}
                          </span>
                        </td>
                        <td style={{ color: "var(--text-muted)", whiteSpace: "nowrap" }}>{fmtDate(project.startDate)}</td>
                        <td style={{ color: "var(--text-muted)", whiteSpace: "nowrap" }}>{fmtDate(project.endDate)}</td>
                        <td>{getStatusBadge(project)}</td>
                        <td>
                          <div style={{ display: "flex", gap: "8px" }}>
                            {/* Edit */}
                            <button style={{ color: "var(--text-muted)" }} title="Edit" onClick={() => openEditModal(project)}>
                              <svg width="18" height="18" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75}
                                  d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                              </svg>
                            </button>
                            {/* Archive */}
                            <button
                              style={{ color: "#d97706" }}
                              title="Arsipkan Proyek"
                              onClick={() => openArchiveConfirm(project.id, project.name)}
                            >
                              <svg width="18" height="18" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75}
                                  d="M5 8h14M5 8a2 2 0 110-4h14a2 2 0 110 4M5 8v10a2 2 0 002 2h10a2 2 0 002-2V8m-9 4h4" />
                              </svg>
                            </button>
                            {/* Hapus */}
                            <button
                              style={{ color: "var(--danger)" }}
                              title="Hapus"
                              disabled={deleteId === project.id}
                              onClick={() => handleDelete(project.id, project.name)}
                            >
                              <svg width="18" height="18" fill="none" stroke="currentColor" viewBox="0 0 24 24">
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
        </>
      )}

      {/* ── Tabel Proyek Arsip ── */}
      {activeTab === "archived" && (
        <>
          {searchTerm && (
            <div style={{ marginBottom: "8px", fontSize: "13px", color: "var(--text-muted)", paddingLeft: "2px" }}>
              Menampilkan <strong>{displayArchivedProjects.length}</strong> dari <strong>{archivedProjects.length}</strong> proyek arsip
            </div>
          )}
          {archivedProjects.length === 0 ? (
            <div className="card" style={{ padding: "48px", textAlign: "center", color: "var(--text-muted)" }}>
              <svg width="48" height="48" fill="none" stroke="currentColor" viewBox="0 0 24 24" style={{ margin: "0 auto 16px", opacity: 0.3 }}>
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
                  d="M5 8h14M5 8a2 2 0 110-4h14a2 2 0 110 4M5 8v10a2 2 0 002 2h10a2 2 0 002-2V8m-9 4h4" />
              </svg>
              <div style={{ fontSize: "15px", fontWeight: 500, marginBottom: "6px" }}>Belum ada proyek yang diarsipkan</div>
              <div style={{ fontSize: "13px" }}>Proyek yang diarsipkan akan muncul di sini.</div>
            </div>
          ) : (
            <div className="card" style={{ padding: "0" }}>
              <div className="table-container">
                <table className="table" style={{ minWidth: "650px" }}>
                  <thead>
                    <tr>
                      <th>Nama Proyek</th>
                      <th>Lokasi</th>
                      <th>Deskripsi</th>
                      <th>Tgl Mulai</th>
                      <th>Tgl Selesai</th>
                      <th>Diarsipkan</th>
                      <th>Aksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {displayArchivedProjects.length === 0 ? (
                      <tr>
                        <td colSpan={7} style={{ textAlign: "center", padding: "24px" }}>
                          Tidak ada proyek arsip dengan nama &ldquo;{searchTerm}&rdquo;.
                        </td>
                      </tr>
                    ) : (
                      displayArchivedProjects.map((project) => (
                        <tr key={project.id} style={{ opacity: 0.8 }}>
                          <td>
                            <div style={{ fontWeight: 600, fontSize: "14px", color: "var(--text-main)" }}>{project.name}</div>
                            <div style={{ fontSize: "12px", color: "var(--text-muted)", marginTop: "4px" }}>
                              ID: PROJ-{currentYear}-{String(project.id).padStart(3, "0")}
                            </div>
                          </td>
                          <td style={{ color: "var(--text-muted)" }}>{project.location}</td>
                          <td style={{ color: "var(--text-muted)", maxWidth: "200px" }}>
                            <span className="truncate block" title={project.description ?? undefined}>
                              {project.description || <span style={{ color: "var(--text-light)", fontStyle: "italic" }}>-</span>}
                            </span>
                          </td>
                          <td style={{ color: "var(--text-muted)", whiteSpace: "nowrap" }}>{fmtDate(project.startDate)}</td>
                          <td style={{ color: "var(--text-muted)", whiteSpace: "nowrap" }}>{fmtDate(project.endDate)}</td>
                          <td style={{ color: "var(--text-muted)", whiteSpace: "nowrap", fontSize: "12px" }}>
                            {fmtDateTime(project.archivedAt)}
                          </td>
                          <td>
                            <button
                              className="btn-secondary"
                              style={{ padding: "6px 14px", fontSize: "13px", display: "flex", alignItems: "center", gap: "6px" }}
                              title="Pulihkan ke daftar aktif"
                              onClick={() => openRestoreConfirm(project.id, project.name)}
                            >
                              <svg width="14" height="14" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                                  d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                              </svg>
                              Restore
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}

      {/* ── Modal Tambah Proyek Baru ── */}
      {showAddModal && (
        <div className="modal-overlay">
          <div className="modal-content">
            <div className="modal-header">
              <h2>Tambah Proyek Baru</h2>
              <button onClick={() => setShowAddModal(false)} style={{ color: "var(--text-muted)" }}>
                <svg width="20" height="20" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            <form onSubmit={handleAdd}>
              <div className="modal-body">
                <div className="form-group">
                  <label>Nama Proyek</label>
                  <input type="text" className="input-field" required placeholder="Contoh: Pembangunan Ruko Graha"
                    value={addForm.name} onChange={(e) => setAddForm({ ...addForm, name: e.target.value })} />
                </div>
                <div className="form-group">
                  <label>Lokasi</label>
                  <input type="text" className="input-field" required placeholder="Contoh: Jl. Ahmad Yani No. 12"
                    value={addForm.location} onChange={(e) => setAddForm({ ...addForm, location: e.target.value })} />
                </div>
                <div className="form-group">
                  <label>Deskripsi (Opsional)</label>
                  <textarea className="input-field" rows={3} placeholder="Catatan tambahan mengenai proyek..."
                    value={addForm.description} onChange={(e) => setAddForm({ ...addForm, description: e.target.value })} />
                </div>
                <div className="form-group">
                  <label>Status</label>
                  <CustomSelect value={addForm.is_active ? "true" : "false"}
                    onChange={(val) => setAddForm({ ...addForm, is_active: val === "true" })}
                    options={[{ value: "true", label: "Aktif" }, { value: "false", label: "Selesai" }]} />
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn-secondary" onClick={() => setShowAddModal(false)}>Batal</button>
                <button type="submit" className="btn-primary" disabled={addLoading}>
                  {addLoading ? "Menyimpan..." : "Simpan Proyek"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Modal Edit Proyek ── */}
      {showEditModal && (
        <div className="modal-overlay">
          <div className="modal-content">
            <div className="modal-header">
              <h2>Edit Proyek</h2>
              <button onClick={() => setShowEditModal(false)} style={{ color: "var(--text-muted)" }}>
                <svg width="20" height="20" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            <form onSubmit={handleEdit}>
              <div className="modal-body">
                <div className="form-group">
                  <label>Nama Proyek</label>
                  <input type="text" className="input-field" required value={editForm.name}
                    onChange={(e) => setEditForm({ ...editForm, name: e.target.value })} />
                </div>
                <div className="form-group">
                  <label>Lokasi</label>
                  <input type="text" className="input-field" required value={editForm.location}
                    onChange={(e) => setEditForm({ ...editForm, location: e.target.value })} />
                </div>
                <div className="form-group">
                  <label>Deskripsi (Opsional)</label>
                  <textarea className="input-field" rows={3} value={editForm.description}
                    onChange={(e) => setEditForm({ ...editForm, description: e.target.value })} />
                </div>
                <div className="form-group">
                  <label style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                    Tanggal Mulai
                    <span style={{ fontSize: "10px", fontWeight: 600, background: "#fef3c7", color: "#92400e", padding: "1px 6px", borderRadius: "999px", border: "1px solid #fde68a" }}>otomatis</span>
                  </label>
                  <input type="text" className="input-field" readOnly disabled
                    value={editForm.start_date ? fmtDate(editForm.start_date) : "Belum diset"}
                    style={{ backgroundColor: "#f8fafc", color: "#64748b", cursor: "not-allowed" }} />
                  <p style={{ fontSize: "11px", color: "#94a3b8", marginTop: "4px" }}>Tanggal mulai ditetapkan otomatis saat proyek pertama kali dibuat.</p>
                </div>
                <div className="form-group">
                  <label>Tanggal Selesai</label>
                  <input type="date" className="input-field" min={editForm.start_date || undefined}
                    value={editForm.end_date} onChange={(e) => setEditForm({ ...editForm, end_date: e.target.value })} />
                  <p style={{ fontSize: "11px", color: "#94a3b8", marginTop: "4px" }}>Kosongkan untuk mengisi otomatis saat status proyek diubah ke &quot;Selesai&quot;.</p>
                </div>
                <div className="form-group">
                  <label>Status</label>
                  <CustomSelect value={editForm.is_active ? "true" : "false"}
                    onChange={(val) => {
                      const isActive = val === "true";
                      setEditForm((prev) => ({ ...prev, is_active: isActive, end_date: isActive ? "" : prev.end_date }));
                    }}
                    options={[{ value: "true", label: "Aktif" }, { value: "false", label: "Selesai" }]} />
                  {!editForm.is_active && !editForm.end_date && (
                    <p style={{ fontSize: "11px", color: "#d97706", marginTop: "6px" }}>⚡ Tanggal selesai akan otomatis diisi hari ini saat disimpan.</p>
                  )}
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn-secondary" onClick={() => setShowEditModal(false)}>Batal</button>
                <button type="submit" className="btn-primary" disabled={editLoading}>
                  {editLoading ? "Menyimpan..." : "Simpan Perubahan"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Dialog Konfirmasi Archive ── */}
      {showArchiveConfirm && (
        <div className="modal-overlay">
          <div className="modal-content" style={{ maxWidth: "420px" }}>
            <div className="modal-header">
              <h2 style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                <svg width="22" height="22" fill="none" stroke="#d97706" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                    d="M5 8h14M5 8a2 2 0 110-4h14a2 2 0 110 4M5 8v10a2 2 0 002 2h10a2 2 0 002-2V8m-9 4h4" />
                </svg>
                Arsipkan Proyek
              </h2>
            </div>
            <div className="modal-body">
              <p style={{ fontSize: "14px", color: "var(--text-muted)", lineHeight: 1.6 }}>
                Proyek <strong style={{ color: "var(--text-main)" }}>&ldquo;{archiveName}&rdquo;</strong> akan dipindahkan ke arsip.
              </p>
              <p style={{ fontSize: "13px", color: "var(--text-muted)", marginTop: "10px", lineHeight: 1.6 }}>
                Proyek tidak akan muncul di daftar proyek aktif. Semua data pekerja, absensi, dan riwayat upah tetap tersimpan dan dapat dilihat kapan saja.
              </p>
            </div>
            <div className="modal-footer">
              <button className="btn-secondary" onClick={() => setShowArchiveConfirm(false)} disabled={archiveLoading}>
                Batal
              </button>
              <button
                onClick={handleArchive}
                disabled={archiveLoading}
                style={{
                  padding: "10px 20px",
                  background: "#d97706",
                  color: "#fff",
                  border: "none",
                  borderRadius: "8px",
                  cursor: "pointer",
                  fontSize: "14px",
                  fontWeight: 600,
                }}
              >
                {archiveLoading ? "Mengarsipkan..." : "Ya, Arsipkan"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Dialog Konfirmasi Restore ── */}
      {showRestoreConfirm && (
        <div className="modal-overlay">
          <div className="modal-content" style={{ maxWidth: "420px" }}>
            <div className="modal-header">
              <h2 style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                <svg width="22" height="22" fill="none" stroke="#16a34a" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                    d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                </svg>
                Pulihkan Proyek
              </h2>
            </div>
            <div className="modal-body">
              <p style={{ fontSize: "14px", color: "var(--text-muted)", lineHeight: 1.6 }}>
                Proyek <strong style={{ color: "var(--text-main)" }}>&ldquo;{restoreName}&rdquo;</strong> akan dipulihkan ke daftar proyek aktif.
              </p>
              <p style={{ fontSize: "13px", color: "var(--text-muted)", marginTop: "10px", lineHeight: 1.6 }}>
                Semua data akan tetap utuh seperti sebelum diarsipkan.
              </p>
            </div>
            <div className="modal-footer">
              <button className="btn-secondary" onClick={() => setShowRestoreConfirm(false)} disabled={restoreLoading}>
                Batal
              </button>
              <button
                onClick={handleRestore}
                disabled={restoreLoading}
                style={{
                  padding: "10px 20px",
                  background: "#16a34a",
                  color: "#fff",
                  border: "none",
                  borderRadius: "8px",
                  cursor: "pointer",
                  fontSize: "14px",
                  fontWeight: 600,
                }}
              >
                {restoreLoading ? "Memulihkan..." : "Ya, Pulihkan"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

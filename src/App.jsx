import { useState, useEffect } from "react";
import { BarChart3, TrendingUp, DollarSign, Clock, Plus, Download } from "lucide-react";
import { supabase } from "./supabase";

const SITES = ["Orlando", "Tampa"];
const STATUS_OPTIONS = ["Planning", "In Progress", "On Hold", "Completed", "Cancelled"];
const PROJECT_STEPS = ["Initial Planning","Scope Definition","Budget Approval","Vendor Selection","Design Phase","Procurement","Installation","Testing","Go-Live","Completed"];
const WISHLIST_STATUSES = ["Under Review", "Approved", "On Hold", "Rejected"];
const QUOTE_OPTIONS = ["Pending", "Requested", "Received"];

const defaultProject = {
  site: "Orlando", status: "Planning", progress: 0, estCost: "",
  leadTime: "", poNumber: "",
  assign1: "", assign2: "", assign3: "", assign4: "", assign5: "", assign6: "",
  stakeholders: "", steps: "Initial Planning", startDate: "", endDate: ""
};
const defaultWishlist = {
  site: "Orlando", status: "Under Review", estimatedCost: "",
  quote: "Pending", priority: "Medium", assignedTo: "", notes: ""
};

const statusColors = {
  Planning: "bg-orange-100 text-orange-700 border-orange-300",
  "In Progress": "bg-blue-100 text-blue-700 border-blue-300",
  "On Hold": "bg-yellow-100 text-yellow-700 border-yellow-300",
  Completed: "bg-green-100 text-green-700 border-green-300",
  Cancelled: "bg-red-100 text-red-700 border-red-300",
};
const priorityColors = {
  High: "bg-red-100 text-red-700",
  Medium: "bg-yellow-100 text-yellow-700",
  Low: "bg-green-100 text-green-700",
};
const wishStatusColors = {
  Approved: "bg-green-100 text-green-700",
  "Under Review": "bg-yellow-100 text-yellow-700",
  "On Hold": "bg-gray-100 text-gray-700",
  Rejected: "bg-red-100 text-red-700",
};

// Map Supabase snake_case → app camelCase
const mapProject = (p) => ({
  id: p.id,
  site: p.site || "",
  status: p.status || "Planning",
  progress: p.progress || 0,
  estCost: p.est_cost || 0,
  leadTime: p.lead_time || "",
  poNumber: p.po_number || "",
  assign1: p.assign1 || "",
  assign2: p.assign2 || "",
  assign3: p.assign3 || "",
  assign4: p.assign4 || "",
  assign5: p.assign5 || "",
  assign6: p.assign6 || "",
  stakeholders: p.stakeholders || "",
  steps: p.steps || "",
  startDate: p.start_date || "",
  endDate: p.end_date || "",
});

const unMapProject = (p) => ({
  site: p.site,
  status: p.status,
  progress: p.progress,
  est_cost: parseFloat(p.estCost) || 0,
  lead_time: p.leadTime,
  po_number: p.poNumber,
  assign1: p.assign1,
  assign2: p.assign2,
  assign3: p.assign3,
  assign4: p.assign4,
  assign5: p.assign5,
  assign6: p.assign6,
  stakeholders: p.stakeholders,
  steps: p.steps,
  start_date: p.startDate,
  end_date: p.endDate,
});

const mapWish = (i) => ({
  id: i.id,
  site: i.site || "",
  status: i.status || "Under Review",
  estimatedCost: i.estimated_cost || 0,
  quote: i.quote || "Pending",
  priority: i.priority || "Medium",
  assignedTo: i.assigned_to || "",
  notes: i.notes || "",
});

const unMapWish = (i) => ({
  site: i.site,
  status: i.status,
  estimated_cost: parseFloat(i.estimatedCost) || 0,
  quote: i.quote,
  priority: i.priority,
  assigned_to: i.assignedTo,
  notes: i.notes,
});

const mapComment = (c) => ({
  id: c.id,
  projectId: c.project_id,
  author: c.author || "",
  text: c.text || "",
  timestamp: c.timestamp,
});

const mapAttachment = (a) => ({
  id: a.id,
  projectId: a.project_id,
  name: a.name || "",
  size: a.size || "",
  type: a.type || "",
  uploadedAt: a.uploaded_at,
});

function Badge({ label, cls }) {
  return <span className={`px-2 py-0.5 rounded-full text-xs font-semibold border ${cls}`}>{label}</span>;
}

function ProgressBar({ value, color = "bg-blue-600" }) {
  return (
    <div className="w-full bg-gray-200 rounded-full h-2">
      <div className={`${color} h-2 rounded-full transition-all`} style={{ width: `${value}%` }} />
    </div>
  );
}

function StatCard({ icon, iconBg, value, label }) {
  return (
    <div className="bg-white p-6 rounded-lg shadow-sm border border-gray-200">
      <div className="flex items-center gap-3">
        <div className={`p-3 ${iconBg} rounded-lg`}>{icon}</div>
        <div>
          <div className="text-2xl font-bold text-gray-900">{value}</div>
          <div className="text-sm text-gray-600">{label}</div>
        </div>
      </div>
    </div>
  );
}

function TeamList(project) {
  return [project.assign1,project.assign2,project.assign3,project.assign4,project.assign5,project.assign6].filter(Boolean).join(", ");
}

export default function ProjectManager() {
  const [view, setView] = useState("dashboard");
  const [projects, setProjects] = useState([]);
  const [wishlist, setWishlist] = useState([]);
  const [comments, setComments] = useState([]);
  const [attachments, setAttachments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [siteFilter, setSiteFilter] = useState("All");

  const [showAdd, setShowAdd] = useState(false);
  const [showEdit, setShowEdit] = useState(false);
  const [editProject, setEditProject] = useState(null);
  const [editTab, setEditTab] = useState("details");
  const [showWishModal, setShowWishModal] = useState(false);
  const [editWish, setEditWish] = useState(null);

  const [newProject, setNewProject] = useState({ ...defaultProject });
  const [newWish, setNewWish] = useState({ ...defaultWishlist });
  const [newComment, setNewComment] = useState({ author: "", text: "" });
  const [newAttachment, setNewAttachment] = useState({ name: "", size: "", type: "" });

  // Load all data on mount
  useEffect(() => { loadAll(); }, []);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [{ data: pd }, { data: wd }, { data: cd }, { data: ad }] = await Promise.all([
        supabase.from("projects").select("*").order("created_at", { ascending: true }),
        supabase.from("wishlist").select("*").order("created_at", { ascending: true }),
        supabase.from("comments").select("*").order("timestamp", { ascending: true }),
        supabase.from("attachments").select("*").order("uploaded_at", { ascending: true }),
      ]);
      setProjects((pd || []).map(mapProject));
      setWishlist((wd || []).map(mapWish));
      setComments((cd || []).map(mapComment));
      setAttachments((ad || []).map(mapAttachment));
    } catch (e) {
      alert("Failed to load data. Check your Supabase connection.");
    }
    setLoading(false);
  };

  const stats = {
    total: projects.length,
    active: projects.filter(p => p.status === "In Progress").length,
    completed: projects.filter(p => p.status === "Completed").length,
    totalCost: projects.reduce((s, p) => s + (Number(p.estCost) || 0), 0),
    avgProgress: projects.length ? Math.round(projects.reduce((s, p) => s + p.progress, 0) / projects.length) : 0,
  };

  const addProject = async () => {
    setSaving(true);
    const { error } = await supabase.from("projects").insert([unMapProject(newProject)]);
    if (error) { alert("Error saving project: " + error.message); setSaving(false); return; }
    await loadAll();
    setShowAdd(false);
    setNewProject({ ...defaultProject });
    setSaving(false);
  };

  const saveEdit = async () => {
    setSaving(true);
    const { error } = await supabase.from("projects").update(unMapProject(editProject)).eq("id", editProject.id);
    if (error) { alert("Error updating project: " + error.message); setSaving(false); return; }
    await loadAll();
    setShowEdit(false);
    setEditProject(null);
    setSaving(false);
  };

  const deleteProject = async (id) => {
    if (!confirm("Delete this project?")) return;
    await supabase.from("projects").delete().eq("id", id);
    await loadAll();
  };

  const addWish = async () => {
    setSaving(true);
    const { error } = await supabase.from("wishlist").insert([unMapWish(newWish)]);
    if (error) { alert("Error saving request: " + error.message); setSaving(false); return; }
    await loadAll();
    setShowWishModal(false);
    setNewWish({ ...defaultWishlist });
    setSaving(false);
  };

  const saveWishEdit = async () => {
    setSaving(true);
    const { error } = await supabase.from("wishlist").update(unMapWish(editWish)).eq("id", editWish.id);
    if (error) { alert("Error updating request: " + error.message); setSaving(false); return; }
    await loadAll();
    setShowWishModal(false);
    setEditWish(null);
    setSaving(false);
  };

  const deleteWish = async (id) => {
    if (!confirm("Delete this item?")) return;
    await supabase.from("wishlist").delete().eq("id", id);
    await loadAll();
  };

  const addComment = async (pid) => {
    if (!newComment.author || !newComment.text) return alert("Fill in both fields");
    const { error } = await supabase.from("comments").insert([{ project_id: pid, author: newComment.author, text: newComment.text }]);
    if (error) { alert("Error saving comment: " + error.message); return; }
    await loadAll();
    setNewComment({ author: "", text: "" });
  };

  const deleteComment = async (cid) => {
    await supabase.from("comments").delete().eq("id", cid);
    await loadAll();
  };

  const addAttachment = async (pid) => {
    if (!newAttachment.name) return alert("Enter file name");
    const { error } = await supabase.from("attachments").insert([{ project_id: pid, name: newAttachment.name, size: newAttachment.size || "Unknown", type: newAttachment.type || "Unknown" }]);
    if (error) { alert("Error saving attachment: " + error.message); return; }
    await loadAll();
    setNewAttachment({ name: "", size: "", type: "" });
  };

  const deleteAttachment = async (aid) => {
    await supabase.from("attachments").delete().eq("id", aid);
    await loadAll();
  };

  const exportToExcel = async () => {
    try {
      const XLSX = await import("https://cdn.sheetjs.com/xlsx-0.20.1/package/xlsx.mjs");
      const wb = XLSX.utils.book_new();
      const pData = [
        ["Site","Status","Progress","Est Cost","Lead Time","PO #","Assign1","Assign2","Assign3","Assign4","Assign5","Assign6","Stakeholders","Step","Start","End"],
        ...projects.map(p => [p.site,p.status,`${p.progress}%`,p.estCost,p.leadTime,p.poNumber,p.assign1,p.assign2,p.assign3,p.assign4,p.assign5,p.assign6,p.stakeholders,p.steps,p.startDate,p.endDate])
      ];
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(pData), "Projects");
      const wData = [
        ["Site","Status","Est Cost","Quote","Priority","Assigned To","Notes"],
        ...wishlist.map(i => [i.site,i.status,i.estimatedCost,i.quote,i.priority,i.assignedTo,i.notes])
      ];
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(wData), "Wishlist");
      const totalW = wishlist.reduce((s, i) => s + (Number(i.estimatedCost) || 0), 0);
      const orCost = projects.filter(p => p.site === "Orlando").reduce((s, p) => s + (Number(p.estCost) || 0), 0);
      const taCost = projects.filter(p => p.site === "Tampa").reduce((s, p) => s + (Number(p.estCost) || 0), 0);
      const sumData = [["Budget Summary"],[""],["Category","Amount"],["Total Projects Budget",stats.totalCost],["Total Wishlist Budget",totalW],["Combined Total",stats.totalCost+totalW],[""],["By Site"],["Orlando Projects",orCost],["Tampa Projects",taCost]];
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(sumData), "Budget Summary");
      XLSX.writeFile(wb, "Disney_Central_Projects.xlsx");
    } catch (e) { alert("Export failed. Please try again."); }
  };

  const filteredProjects = projects.filter(p => {
    const q = search.toLowerCase();
    const matchSearch = !q || p.site.toLowerCase().includes(q) || p.stakeholders.toLowerCase().includes(q) || p.steps.toLowerCase().includes(q) || p.poNumber.toLowerCase().includes(q);
    const matchStatus = statusFilter === "All" || p.status === statusFilter;
    const matchSite = siteFilter === "All" || p.site === siteFilter;
    return matchSearch && matchStatus && matchSite;
  });

  const projectComments = (pid) => comments.filter(c => c.projectId === pid);
  const projectAttachments = (pid) => attachments.filter(a => a.projectId === pid);

  const tabs = ["dashboard", "projects", "timeline", "team", "wishlist", "reports"];
  const Field = ({ label, children }) => (
    <div>
      <label className="block text-sm font-semibold text-gray-700 mb-1">{label}</label>
      {children}
    </div>
  );
  const inp = "w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500";

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="w-10 h-10 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
          <p className="text-gray-600 font-medium">Loading project data...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-gradient-to-r from-blue-900 to-blue-700 text-white shadow-lg">
        <div className="max-w-7xl mx-auto px-6 py-6">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-3xl font-bold">Disney Central Project Manager</h1>
              <p className="text-blue-200 mt-1">Operations Dashboard &amp; Tracking</p>
            </div>
            <div className="flex gap-3">
              {saving && <span className="text-blue-200 text-sm self-center">Saving...</span>}
              <button onClick={exportToExcel} className="flex items-center gap-2 bg-green-600 hover:bg-green-700 px-4 py-2 rounded-lg transition-colors text-sm font-medium">
                <Download size={18}/> Export
              </button>
              <button
                onClick={() => { if (view === "wishlist") { setShowWishModal(true); setEditWish(null); } else setShowAdd(true); }}
                className="flex items-center gap-2 bg-blue-600 hover:bg-blue-500 border border-blue-400 px-4 py-2 rounded-lg transition-colors text-sm font-medium"
              >
                <Plus size={18}/> {view === "wishlist" ? "New Request" : "New Project"}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Nav */}
      <div className="bg-white shadow-sm border-b">
        <div className="max-w-7xl mx-auto px-6">
          <div className="flex gap-1">
            {tabs.map(t => (
              <button key={t} onClick={() => setView(t)}
                className={`px-4 py-4 border-b-2 capitalize font-medium text-sm transition-colors ${view === t ? "border-blue-600 text-blue-600" : "border-transparent text-gray-600 hover:text-gray-900"}`}>
                {t}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-6 py-8">

        {/* DASHBOARD */}
        {view === "dashboard" && (
          <div className="space-y-6">
            <div className="grid grid-cols-5 gap-4">
              <StatCard icon={<BarChart3 className="text-blue-600" size={24}/>} iconBg="bg-blue-100" value={stats.total} label="Total Projects"/>
              <StatCard icon={<TrendingUp className="text-green-600" size={24}/>} iconBg="bg-green-100" value={stats.active} label="Active"/>
              <StatCard icon={<BarChart3 className="text-purple-600" size={24}/>} iconBg="bg-purple-100" value={`${stats.avgProgress}%`} label="Avg Progress"/>
              <StatCard icon={<DollarSign className="text-orange-600" size={24}/>} iconBg="bg-orange-100" value={`$${(stats.totalCost/1000).toFixed(0)}k`} label="Total Budget"/>
              <StatCard icon={<Clock className="text-blue-600" size={24}/>} iconBg="bg-blue-100" value={stats.completed} label="Completed"/>
            </div>
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
              <h2 className="text-xl font-bold text-gray-900 mb-4">Active Projects Overview</h2>
              <div className="space-y-3">
                {projects.filter(p => p.status === "In Progress").map(p => (
                  <div key={p.id} className="flex items-center gap-4 p-4 bg-gray-50 rounded-lg">
                    <div className="flex-1">
                      <div className="font-semibold text-gray-900">{p.site}</div>
                      <div className="text-sm text-gray-600">{p.steps}</div>
                    </div>
                    <div className="flex items-center gap-4">
                      <div className="text-right">
                        <div className="text-xs font-medium text-gray-500">Assigned</div>
                        <div className="text-sm text-gray-900">{TeamList(p)}</div>
                      </div>
                      <div className="w-32">
                        <div className="flex justify-between text-xs mb-1">
                          <span className="text-gray-500">Progress</span>
                          <span className="font-semibold text-gray-900">{p.progress}%</span>
                        </div>
                        <ProgressBar value={p.progress}/>
                      </div>
                    </div>
                  </div>
                ))}
                {projects.filter(p => p.status === "In Progress").length === 0 && (
                  <p className="text-sm text-gray-500 text-center py-4">No active projects</p>
                )}
              </div>
            </div>
          </div>
        )}

        {/* PROJECTS */}
        {view === "projects" && (
          <div className="bg-white rounded-lg shadow-sm border border-gray-200">
            <div className="p-4 border-b border-gray-200 bg-gray-50">
              <div className="flex gap-3">
                <input type="text" placeholder="Search projects, sites, stakeholders..." value={search} onChange={e => setSearch(e.target.value)} className={`flex-1 ${inp}`}/>
                <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)} className={inp} style={{width:"auto"}}>
                  <option value="All">All Status</option>
                  {STATUS_OPTIONS.map(s => <option key={s}>{s}</option>)}
                </select>
                <select value={siteFilter} onChange={e => setSiteFilter(e.target.value)} className={inp} style={{width:"auto"}}>
                  <option value="All">All Sites</option>
                  {SITES.map(s => <option key={s}>{s}</option>)}
                </select>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-gray-50 border-b border-gray-200">
                  <tr>
                    {["Site","Status","Progress","Cost","Lead Time","Team","Current Step","Actions"].map(h => (
                      <th key={h} className={`px-4 py-3 text-xs font-semibold text-gray-600 uppercase ${h==="Actions"?"text-right":"text-left"}`}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {filteredProjects.map(p => (
                    <tr key={p.id} className="hover:bg-gray-50">
                      <td className="px-4 py-4 font-medium text-gray-900">{p.site}</td>
                      <td className="px-4 py-4"><Badge label={p.status} cls={statusColors[p.status]}/></td>
                      <td className="px-4 py-4">
                        <div className="flex items-center gap-2">
                          <div className="w-24"><ProgressBar value={p.progress}/></div>
                          <span className="text-sm font-medium">{p.progress}%</span>
                        </div>
                      </td>
                      <td className="px-4 py-4 text-sm text-gray-900">${Number(p.estCost).toLocaleString()}</td>
                      <td className="px-4 py-4 text-sm text-gray-900">{p.leadTime}</td>
                      <td className="px-4 py-4 text-sm text-gray-900">{TeamList(p)}</td>
                      <td className="px-4 py-4 text-sm text-gray-900">{p.steps}</td>
                      <td className="px-4 py-4">
                        <div className="flex gap-3 justify-end">
                          <button onClick={() => { setEditProject({...p}); setEditTab("details"); setShowEdit(true); }} className="text-blue-600 hover:text-blue-800 text-sm font-medium">Edit</button>
                          <button onClick={() => deleteProject(p.id)} className="text-red-600 hover:text-red-800 text-sm font-medium">Delete</button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {filteredProjects.length === 0 && (
                    <tr><td colSpan={8} className="text-center py-8 text-gray-500 text-sm">No projects match your filters</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TIMELINE */}
        {view === "timeline" && (
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
            <h2 className="text-xl font-bold text-gray-900 mb-6">Project Timeline</h2>
            <div className="space-y-4">
              {projects.map(p => (
                <div key={p.id} className="border-l-4 border-blue-600 pl-4 py-2">
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="font-semibold text-gray-900">{p.site} Project</div>
                      <div className="text-sm text-gray-600 mt-1">{p.startDate} → {p.endDate}</div>
                      <span className={`inline-flex mt-2 px-2 py-0.5 rounded-full text-xs font-semibold border ${statusColors[p.status]}`}>{p.status}</span>
                    </div>
                    <div className="text-right">
                      <div className="text-sm font-medium text-gray-600">Team</div>
                      <div className="text-sm text-gray-900">{TeamList(p)}</div>
                    </div>
                  </div>
                  <div className="mt-3"><ProgressBar value={p.progress}/></div>
                </div>
              ))}
              {projects.length === 0 && <p className="text-sm text-gray-500 text-center py-4">No projects yet</p>}
            </div>
          </div>
        )}

        {/* TEAM */}
        {view === "team" && (
          <div className="grid grid-cols-2 gap-6">
            {[...new Set(projects.flatMap(p => [p.assign1,p.assign2,p.assign3,p.assign4,p.assign5,p.assign6]).filter(Boolean))].map(member => {
              const assigned = projects.filter(p => [p.assign1,p.assign2,p.assign3,p.assign4,p.assign5,p.assign6].includes(member));
              return (
                <div key={member} className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
                  <div className="flex items-center gap-3 mb-4">
                    <div className="w-12 h-12 bg-blue-600 rounded-full flex items-center justify-center text-white font-bold text-lg">{member[0]}</div>
                    <div>
                      <div className="font-bold text-gray-900">{member}</div>
                      <div className="text-sm text-gray-600">{assigned.length} active project{assigned.length !== 1 ? "s" : ""}</div>
                    </div>
                  </div>
                  <div className="space-y-2">
                    {assigned.map(p => (
                      <div key={p.id} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                        <div>
                          <div className="text-sm font-medium text-gray-900">{p.site}</div>
                          <span className={`inline-flex mt-1 px-2 py-0.5 rounded-full text-xs font-semibold border ${statusColors[p.status]}`}>{p.status}</span>
                        </div>
                        <div className="text-sm font-semibold text-gray-900">{p.progress}%</div>
                      </div>
                    ))}
                    {assigned.length === 0 && <p className="text-sm text-gray-400 text-center py-2">No active projects</p>}
                  </div>
                </div>
              );
            })}
            {projects.length === 0 && <p className="text-sm text-gray-500 col-span-2 text-center py-8">No team members assigned yet</p>}
          </div>
        )}

        {/* WISHLIST */}
        {view === "wishlist" && (
          <div className="bg-white rounded-lg shadow-sm border border-gray-200">
            <div className="p-4 border-b border-gray-200">
              <h2 className="text-xl font-bold text-gray-900">Facilities Wish List</h2>
              <p className="text-sm text-gray-600 mt-1">Track facility improvement requests and upgrades</p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-gray-50 border-b border-gray-200">
                  <tr>
                    {["Site","Status","Est Cost","Quote","Priority","Assigned To","Notes","Actions"].map(h => (
                      <th key={h} className={`px-4 py-3 text-xs font-semibold text-gray-600 uppercase ${h==="Actions"?"text-right":"text-left"}`}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {wishlist.map(item => (
                    <tr key={item.id} className="hover:bg-gray-50">
                      <td className="px-4 py-4 font-medium text-gray-900">{item.site}</td>
                      <td className="px-4 py-4"><span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${wishStatusColors[item.status]}`}>{item.status}</span></td>
                      <td className="px-4 py-4 text-sm text-gray-900">${Number(item.estimatedCost).toLocaleString()}</td>
                      <td className="px-4 py-4 text-sm text-gray-900">{item.quote}</td>
                      <td className="px-4 py-4"><span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${priorityColors[item.priority]}`}>{item.priority}</span></td>
                      <td className="px-4 py-4 text-sm font-medium text-gray-900">{item.assignedTo}</td>
                      <td className="px-4 py-4 text-sm text-gray-600 max-w-xs truncate">{item.notes}</td>
                      <td className="px-4 py-4">
                        <div className="flex gap-3 justify-end">
                          <button onClick={() => { setEditWish({...item}); setShowWishModal(true); }} className="text-blue-600 hover:text-blue-800 text-sm font-medium">Edit</button>
                          <button onClick={() => deleteWish(item.id)} className="text-red-600 hover:text-red-800 text-sm font-medium">Delete</button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {wishlist.length === 0 && (
                    <tr><td colSpan={8} className="text-center py-8 text-gray-500 text-sm">No wishlist items yet</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* REPORTS */}
        {view === "reports" && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 gap-6">
              <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
                <h3 className="text-lg font-bold text-gray-900 mb-4">Budget by Site</h3>
                {SITES.map(site => {
                  const cost = projects.filter(p => p.site === site).reduce((s, p) => s + (Number(p.estCost)||0), 0);
                  const pct = stats.totalCost > 0 ? Math.round((cost/stats.totalCost)*100) : 0;
                  return (
                    <div key={site} className="mb-4">
                      <div className="flex justify-between text-sm mb-1">
                        <span className="font-medium text-gray-700">{site}</span>
                        <span className="text-gray-900">${cost.toLocaleString()} ({pct}%)</span>
                      </div>
                      <ProgressBar value={pct}/>
                    </div>
                  );
                })}
              </div>
              <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
                <h3 className="text-lg font-bold text-gray-900 mb-4">Projects by Status</h3>
                {STATUS_OPTIONS.map(s => {
                  const cnt = projects.filter(p => p.status === s).length;
                  const pct = projects.length > 0 ? Math.round((cnt/projects.length)*100) : 0;
                  return (
                    <div key={s} className="mb-3">
                      <div className="flex justify-between text-sm mb-1">
                        <span className="font-medium text-gray-700">{s}</span>
                        <span className="text-gray-900">{cnt}</span>
                      </div>
                      <ProgressBar value={pct}/>
                    </div>
                  );
                })}
              </div>
            </div>
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
              <h3 className="text-lg font-bold text-gray-900 mb-4">Budget Summary</h3>
              <div className="grid grid-cols-3 gap-4">
                {[
                  { label: "Projects Budget", val: `$${stats.totalCost.toLocaleString()}` },
                  { label: "Wishlist Budget", val: `$${wishlist.reduce((s,i) => s+(Number(i.estimatedCost)||0),0).toLocaleString()}` },
                  { label: "Combined Total", val: `$${(stats.totalCost+wishlist.reduce((s,i) => s+(Number(i.estimatedCost)||0),0)).toLocaleString()}` },
                ].map(card => (
                  <div key={card.label} className="p-4 bg-gray-50 rounded-lg border border-gray-200 text-center">
                    <div className="text-2xl font-bold text-gray-900">{card.val}</div>
                    <div className="text-sm text-gray-600 mt-1">{card.label}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ADD PROJECT MODAL */}
      {showAdd && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">
            <div className="p-6 border-b border-gray-200"><h2 className="text-2xl font-bold text-gray-900">New Project</h2></div>
            <div className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <Field label="Site"><select value={newProject.site} onChange={e => setNewProject({...newProject, site: e.target.value})} className={inp}>{SITES.map(s => <option key={s}>{s}</option>)}</select></Field>
                <Field label="Status"><select value={newProject.status} onChange={e => setNewProject({...newProject, status: e.target.value})} className={inp}>{STATUS_OPTIONS.map(s => <option key={s}>{s}</option>)}</select></Field>
              </div>
              <div className="grid grid-cols-3 gap-4">
                <Field label="Est Cost ($)"><input type="number" value={newProject.estCost} onChange={e => setNewProject({...newProject, estCost: e.target.value})} className={inp}/></Field>
                <Field label="Lead Time"><input type="text" placeholder="e.g. 4 weeks" value={newProject.leadTime} onChange={e => setNewProject({...newProject, leadTime: e.target.value})} className={inp}/></Field>
                <Field label="PO Number"><input type="text" value={newProject.poNumber} onChange={e => setNewProject({...newProject, poNumber: e.target.value})} className={inp}/></Field>
              </div>
              <Field label={`Progress — ${newProject.progress}%`}>
                <input type="range" min="0" max="100" step="5" value={newProject.progress} onChange={e => setNewProject({...newProject, progress: parseInt(e.target.value)})} className="w-full"/>
              </Field>
              <div className="grid grid-cols-3 gap-4">
                {["assign1","assign2","assign3","assign4","assign5","assign6"].map((a, i) => (
                  <Field key={a} label={`Assignee ${i+1}`}><input type="text" placeholder="Enter name" value={newProject[a]} onChange={e => setNewProject({...newProject, [a]: e.target.value})} className={inp}/></Field>
                ))}
              </div>
              <Field label="Stakeholders"><input type="text" value={newProject.stakeholders} onChange={e => setNewProject({...newProject, stakeholders: e.target.value})} className={inp}/></Field>
              <Field label="Current Step"><select value={newProject.steps} onChange={e => setNewProject({...newProject, steps: e.target.value})} className={inp}>{PROJECT_STEPS.map(s => <option key={s}>{s}</option>)}</select></Field>
              <div className="grid grid-cols-2 gap-4">
                <Field label="Start Date"><input type="date" value={newProject.startDate} onChange={e => setNewProject({...newProject, startDate: e.target.value})} className={inp}/></Field>
                <Field label="End Date"><input type="date" value={newProject.endDate} onChange={e => setNewProject({...newProject, endDate: e.target.value})} className={inp}/></Field>
              </div>
            </div>
            <div className="p-6 border-t border-gray-200 flex gap-3 justify-end">
              <button onClick={() => setShowAdd(false)} className="px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 font-medium text-sm">Cancel</button>
              <button onClick={addProject} disabled={saving} className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-medium text-sm disabled:opacity-50">{saving ? "Saving..." : "Add Project"}</button>
            </div>
          </div>
        </div>
      )}

      {/* EDIT PROJECT MODAL */}
      {showEdit && editProject && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-3xl max-h-[90vh] overflow-y-auto">
            <div className="p-6 border-b border-gray-200">
              <h2 className="text-2xl font-bold text-gray-900">Edit Project — {editProject.site}</h2>
              <div className="flex gap-4 mt-4">
                {["details","comments","attachments"].map(t => (
                  <button key={t} onClick={() => setEditTab(t)} className={`px-4 py-2 rounded-lg text-sm font-medium capitalize transition-colors ${editTab===t ? "bg-blue-600 text-white" : "bg-gray-100 text-gray-700 hover:bg-gray-200"}`}>{t}</button>
                ))}
              </div>
            </div>

            {editTab === "details" && (
              <div className="p-6 space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <Field label="Site"><select value={editProject.site} onChange={e => setEditProject({...editProject, site: e.target.value})} className={inp}>{SITES.map(s => <option key={s}>{s}</option>)}</select></Field>
                  <Field label="Status"><select value={editProject.status} onChange={e => setEditProject({...editProject, status: e.target.value})} className={inp}>{STATUS_OPTIONS.map(s => <option key={s}>{s}</option>)}</select></Field>
                </div>
                <div className="grid grid-cols-3 gap-4">
                  <Field label="Est Cost ($)"><input type="number" value={editProject.estCost} onChange={e => setEditProject({...editProject, estCost: e.target.value})} className={inp}/></Field>
                  <Field label="Lead Time"><input type="text" value={editProject.leadTime} onChange={e => setEditProject({...editProject, leadTime: e.target.value})} className={inp}/></Field>
                  <Field label="PO Number"><input type="text" value={editProject.poNumber} onChange={e => setEditProject({...editProject, poNumber: e.target.value})} className={inp}/></Field>
                </div>
                <Field label={`Progress — ${editProject.progress}%`}>
                  <input type="range" min="0" max="100" step="5" value={editProject.progress} onChange={e => setEditProject({...editProject, progress: parseInt(e.target.value)})} className="w-full"/>
                </Field>
                <div className="grid grid-cols-3 gap-4">
                  {["assign1","assign2","assign3","assign4","assign5","assign6"].map((a, i) => (
                    <Field key={a} label={`Assignee ${i+1}`}><input type="text" placeholder="Enter name" value={editProject[a]} onChange={e => setEditProject({...editProject, [a]: e.target.value})} className={inp}/></Field>
                  ))}
                </div>
                <Field label="Stakeholders"><input type="text" value={editProject.stakeholders} onChange={e => setEditProject({...editProject, stakeholders: e.target.value})} className={inp}/></Field>
                <Field label="Current Step"><select value={editProject.steps} onChange={e => setEditProject({...editProject, steps: e.target.value})} className={inp}>{PROJECT_STEPS.map(s => <option key={s}>{s}</option>)}</select></Field>
                <div className="grid grid-cols-2 gap-4">
                  <Field label="Start Date"><input type="date" value={editProject.startDate} onChange={e => setEditProject({...editProject, startDate: e.target.value})} className={inp}/></Field>
                  <Field label="End Date"><input type="date" value={editProject.endDate} onChange={e => setEditProject({...editProject, endDate: e.target.value})} className={inp}/></Field>
                </div>
              </div>
            )}

            {editTab === "comments" && (
              <div className="p-6 space-y-4">
                <div className="space-y-3 max-h-60 overflow-y-auto">
                  {projectComments(editProject.id).map(c => (
                    <div key={c.id} className="bg-gray-50 p-3 rounded-lg border border-gray-200">
                      <div className="flex justify-between items-start">
                        <div>
                          <span className="text-sm font-semibold text-gray-900">{c.author}</span>
                          <span className="text-xs text-gray-500 ml-2">{new Date(c.timestamp).toLocaleDateString()}</span>
                        </div>
                        <button onClick={() => deleteComment(c.id)} className="text-red-500 hover:text-red-700 text-xs">Remove</button>
                      </div>
                      <p className="text-sm text-gray-700 mt-1">{c.text}</p>
                    </div>
                  ))}
                  {projectComments(editProject.id).length === 0 && <p className="text-sm text-gray-500 text-center py-4">No comments yet</p>}
                </div>
                <div className="bg-white border border-gray-200 rounded-lg p-4 space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <input placeholder="Your name" value={newComment.author} onChange={e => setNewComment({...newComment, author: e.target.value})} className={inp}/>
                    <input placeholder="Comment..." value={newComment.text} onChange={e => setNewComment({...newComment, text: e.target.value})} className={inp}/>
                  </div>
                  <button onClick={() => addComment(editProject.id)} className="bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-blue-700">Add Comment</button>
                </div>
              </div>
            )}

            {editTab === "attachments" && (
              <div className="p-6 space-y-4">
                <div className="space-y-2 max-h-60 overflow-y-auto">
                  {projectAttachments(editProject.id).map(a => (
                    <div key={a.id} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg border border-gray-200">
                      <div>
                        <div className="text-sm font-medium text-gray-900">{a.name}</div>
                        <div className="text-xs text-gray-500">{a.type} · {a.size} · {new Date(a.uploadedAt).toLocaleDateString()}</div>
                      </div>
                      <button onClick={() => deleteAttachment(a.id)} className="text-red-500 hover:text-red-700 text-xs ml-2">Remove</button>
                    </div>
                  ))}
                  {projectAttachments(editProject.id).length === 0 && <p className="text-sm text-gray-500 text-center py-4">No attachments</p>}
                </div>
                <div className="bg-white border border-gray-200 rounded-lg p-4">
                  <div className="grid grid-cols-4 gap-3">
                    <input className={`col-span-2 ${inp}`} placeholder="File name" value={newAttachment.name} onChange={e => setNewAttachment({...newAttachment, name: e.target.value})}/>
                    <input className={inp} placeholder="Size (2.5MB)" value={newAttachment.size} onChange={e => setNewAttachment({...newAttachment, size: e.target.value})}/>
                    <input className={inp} placeholder="Type (PDF)" value={newAttachment.type} onChange={e => setNewAttachment({...newAttachment, type: e.target.value})}/>
                  </div>
                  <button onClick={() => addAttachment(editProject.id)} className="mt-3 bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-blue-700">Add File</button>
                </div>
              </div>
            )}

            <div className="p-6 border-t border-gray-200 flex gap-3 justify-end">
              <button onClick={() => { setShowEdit(false); setEditProject(null); }} className="px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 font-medium text-sm">Cancel</button>
              <button onClick={saveEdit} disabled={saving} className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-medium text-sm disabled:opacity-50">{saving ? "Saving..." : "Save Changes"}</button>
            </div>
          </div>
        </div>
      )}

      {/* WISHLIST MODAL */}
      {showWishModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">
            <div className="p-6 border-b border-gray-200"><h2 className="text-2xl font-bold text-gray-900">{editWish ? "Edit Request" : "New Wishlist Request"}</h2></div>
            <div className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <Field label="Site"><select value={editWish ? editWish.site : newWish.site} onChange={e => editWish ? setEditWish({...editWish, site: e.target.value}) : setNewWish({...newWish, site: e.target.value})} className={inp}>{SITES.map(s => <option key={s}>{s}</option>)}</select></Field>
                <Field label="Status"><select value={editWish ? editWish.status : newWish.status} onChange={e => editWish ? setEditWish({...editWish, status: e.target.value}) : setNewWish({...newWish, status: e.target.value})} className={inp}>{WISHLIST_STATUSES.map(s => <option key={s}>{s}</option>)}</select></Field>
              </div>
              <div className="grid grid-cols-3 gap-4">
                <Field label="Est Cost ($)"><input type="number" value={editWish ? editWish.estimatedCost : newWish.estimatedCost} onChange={e => editWish ? setEditWish({...editWish, estimatedCost: e.target.value}) : setNewWish({...newWish, estimatedCost: e.target.value})} className={inp}/></Field>
                <Field label="Quote Status"><select value={editWish ? editWish.quote : newWish.quote} onChange={e => editWish ? setEditWish({...editWish, quote: e.target.value}) : setNewWish({...newWish, quote: e.target.value})} className={inp}>{QUOTE_OPTIONS.map(s => <option key={s}>{s}</option>)}</select></Field>
                <Field label="Priority"><select value={editWish ? editWish.priority : newWish.priority} onChange={e => editWish ? setEditWish({...editWish, priority: e.target.value}) : setNewWish({...newWish, priority: e.target.value})} className={inp}>{["Low","Medium","High"].map(s => <option key={s}>{s}</option>)}</select></Field>
              </div>
              <Field label="Assigned To"><input type="text" placeholder="Enter name" value={editWish ? editWish.assignedTo : newWish.assignedTo} onChange={e => editWish ? setEditWish({...editWish, assignedTo: e.target.value}) : setNewWish({...newWish, assignedTo: e.target.value})} className={inp}/></Field>
              <Field label="Notes / Description"><textarea rows={4} value={editWish ? editWish.notes : newWish.notes} onChange={e => editWish ? setEditWish({...editWish, notes: e.target.value}) : setNewWish({...newWish, notes: e.target.value})} placeholder="Describe the facility improvement or upgrade needed..." className={inp}/></Field>
            </div>
            <div className="p-6 border-t border-gray-200 flex gap-3 justify-end">
              <button onClick={() => { setShowWishModal(false); setEditWish(null); }} className="px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 font-medium text-sm">Cancel</button>
              <button onClick={editWish ? saveWishEdit : addWish} disabled={saving} className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-medium text-sm disabled:opacity-50">{saving ? "Saving..." : editWish ? "Save Changes" : "Add Request"}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

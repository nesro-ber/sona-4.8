import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { motion } from "framer-motion";
import { Clock, Briefcase, UserCheck, FileCheck2, Users } from "lucide-react";
import { useMyDemandes, useMissions, useUsers, type LaravelDemande } from "@/hooks/use-api";
import {
  ResponsiveContainer, PieChart, Pie, Cell, Tooltip, Legend,
  BarChart, Bar, XAxis, YAxis, CartesianGrid,
} from "recharts";
import { useMemo } from "react";
import { useAuth } from "@/store/use-auth";

const ORANGE = "#E87722";
const ORANGE_LIGHT = "#FF9955";
const GREEN = "#22c55e";
const RED = "#ef4444";
const BLUE = "#3b82f6";
const GRAY = "#94a3b8";

const MONTHS_FR = ["Jan","Fév","Mar","Avr","Mai","Juin","Juil","Aoû","Sep","Oct","Nov","Déc"];

const STEP_LABELS: Record<string, string> = {
  a_responsable:    "En attente",
  a_admin:          "Validé Resp.",
  a_rh:             "Validé Admin",
  terminee:         "Complété",
  refusee:          "Refusé",
};
const STEP_COLORS: Record<string, string> = {
  a_responsable: ORANGE,
  a_admin:       BLUE,
  a_rh:          ORANGE_LIGHT,
  terminee:      GREEN,
  refusee:       RED,
};

const container = { hidden: { opacity: 0 }, show: { opacity: 1, transition: { staggerChildren: 0.08 } } };
const item = { hidden: { opacity: 0, y: 20 }, show: { opacity: 1, y: 0, transition: { type: "spring", stiffness: 300, damping: 24 } } };

function isMissionActive(m: any, today: Date): boolean {
  if (!m.date_depart || !m.date_retour) return false;
  const start = new Date(m.date_depart);
  const end   = new Date(m.date_retour);
  return start <= today && end >= today;
}

function isMissionDone(m: any, today: Date): boolean {
  if (!m.date_retour) return false;
  return new Date(m.date_retour) < today;
}

export function ManagerDashboard({ userName }: { userName: string }) {
  const { data: demandes = [], isLoading: loadingReqs }    = useMyDemandes();
  const { data: missions  = [], isLoading: loadingMissions } = useMissions();
  const { data: usersData = [], isLoading: loadingUsers }  = useUsers();

  const { user: authUser } = useAuth();
  const managerStructureId = authUser.laravelUser?.structure_id ?? null;

  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const currentMonth = now.getMonth();
  const currentYear  = now.getFullYear();

  // ── Fix 3: filter employees to manager's own service only ──────────────────
  const myTeam = useMemo(() => {
    if (!managerStructureId) return usersData as any[];
    return (usersData as any[]).filter((u) => u.structureId === managerStructureId);
  }, [usersData, managerStructureId]);

  // ── Fix 1: demandes — use correct Laravel fields ────────────────────────────
  const pendingValidations = (demandes as LaravelDemande[]).filter(
    (r) => r.current_step === "a_responsable"
  ).length;

  const validatedThisMonth = (demandes as LaravelDemande[]).filter((r) => {
    if (r.decision_responsable !== "validee") return false;
    if (!r.created_at) return false;
    const d = new Date(r.created_at);
    return d.getMonth() === currentMonth && d.getFullYear() === currentYear;
  }).length;

  // ── Fix 2: missions — derive active/done from dates ────────────────────────
  const activeMissions = useMemo(
    () => (missions as any[]).filter((m) => isMissionActive(m, today)),
    [missions, today]
  );
  const doneMissions = useMemo(
    () => (missions as any[]).filter((m) => isMissionDone(m, today)),
    [missions, today]
  );

  const reportsToReview = doneMissions.filter((m) => m.rapport != null).length;

  // ── Fix 3: availability — scoped to my team ────────────────────────────────
  const onMissionUserIds = new Set(activeMissions.map((m: any) => m.user_id));

  const onLeaveUserIds = new Set(
    (demandes as LaravelDemande[])
      .filter((r) => r.type_demande === "conge" && r.statut_demande === "approuvee")
      .map((r) => r.user_id)
  );

  const totalTeam  = myTeam.length;
  const enMission  = myTeam.filter((u) => onMissionUserIds.has(u.id)).length;
  const enConge    = myTeam.filter((u) => !onMissionUserIds.has(u.id) && onLeaveUserIds.has(u.id)).length;
  const disponibles = Math.max(0, totalTeam - enMission - enConge);

  const teamAvailability = [
    { name: "Disponibles", value: disponibles, color: GREEN },
    { name: "En mission",  value: enMission,   color: ORANGE },
    { name: "En congé",    value: enConge,      color: BLUE },
  ].filter((d) => d.value > 0);

  // ── Fix 1: pipeline — from demandes via Laravel fields ─────────────────────
  const requestsPipeline = useMemo(() => {
    const map = new Map<string, number>();
    (demandes as LaravelDemande[]).forEach((r) => {
      const step = r.current_step;
      map.set(step, (map.get(step) || 0) + 1);
    });
    return Array.from(map.entries()).map(([k, v]) => ({
      name:  STEP_LABELS[k] || k,
      value: v,
      color: STEP_COLORS[k] || GRAY,
    }));
  }, [demandes]);

  // ── Fix 1: validation load — from demandes via created_at ─────────────────
  const validationsByMonth = useMemo(() => {
    const buckets: { name: string; value: number; year: number; month: number }[] = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(currentYear, currentMonth - i, 1);
      buckets.push({ name: MONTHS_FR[d.getMonth()], value: 0, year: d.getFullYear(), month: d.getMonth() });
    }
    (demandes as LaravelDemande[]).forEach((r) => {
      if (!r.created_at) return;
      const d = new Date(r.created_at);
      const b = buckets.find((x) => x.year === d.getFullYear() && x.month === d.getMonth());
      if (b) b.value += 1;
    });
    return buckets.map(({ name, value }) => ({ name, value }));
  }, [demandes, currentMonth, currentYear]);

  // ── Fix 2 + 3: employees on mission — scoped to team ──────────────────────
  const employeesOnMission = useMemo(() => {
    const userMap = new Map<number, any>();
    (usersData as any[]).forEach((u) => userMap.set(u.id, u));
    return activeMissions.slice(0, 5).map((m: any) => {
      const u = userMap.get(m.user_id);
      return {
        id:         m.id,
        name:       u?.fullName || `Utilisateur #${m.user_id}`,
        department: u?.department || "—",
        itineraire: m.itineraire || m.description || "—",
        startDate:  m.date_depart ? new Date(m.date_depart).toLocaleDateString("fr-FR") : "—",
      };
    });
  }, [activeMissions, usersData]);

  const kpis = [
    { title: "Demandes à Valider",   value: pendingValidations,  sub: pendingValidations > 0 ? "Action requise" : "Tout est traité", icon: Clock,      urgent: pendingValidations > 0, loading: loadingReqs },
    { title: "Missions Actives",     value: activeMissions.length, sub: "En cours en ce moment",                                      icon: Briefcase,  loading: loadingMissions },
    { title: "Employés Disponibles", value: disponibles,          sub: `Sur ${totalTeam} dans votre service`,                         icon: UserCheck,  loading: loadingUsers },
    { title: "Rapports à Examiner", value: reportsToReview,      sub: "Missions terminées avec rapport",                              icon: FileCheck2, loading: loadingMissions },
  ];

  return (
    <div className="space-y-8 pb-8">
      <div className="flex flex-col gap-2">
        <h1 className="text-3xl font-bold text-foreground">Bonjour, {userName}</h1>
        <p className="text-muted-foreground text-lg">Suivi de l'équipe, des missions et des validations.</p>
      </div>

      <motion.div variants={container} initial="hidden" animate="show" className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
        {kpis.map((k, idx) => (
          <motion.div key={idx} variants={item}>
            <KpiCard {...k} />
          </motion.div>
        ))}
      </motion.div>

      <div className="grid gap-6 lg:grid-cols-2">
        <ChartCard title="Disponibilité de l'Équipe" description="Qui est disponible aujourd'hui dans votre service ?" loading={loadingUsers || loadingMissions || loadingReqs} empty={teamAvailability.length === 0} emptyText="Aucun employé dans votre service">
          <ResponsiveContainer width="100%" height={300}>
            <PieChart>
              <Pie data={teamAvailability} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={60} outerRadius={100} paddingAngle={3}>
                {teamAvailability.map((entry, i) => <Cell key={i} fill={entry.color} />)}
              </Pie>
              <Tooltip contentStyle={{ borderRadius: 12, border: "1px solid #fed7aa", fontSize: 12 }} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
            </PieChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Pipeline des Demandes" description="Statut de toutes les demandes" loading={loadingReqs} empty={requestsPipeline.length === 0} emptyText="Aucune demande pour le moment">
          <ResponsiveContainer width="100%" height={300}>
            <PieChart>
              <Pie data={requestsPipeline} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={60} outerRadius={100} paddingAngle={3}>
                {requestsPipeline.map((entry, i) => <Cell key={i} fill={entry.color} />)}
              </Pie>
              <Tooltip contentStyle={{ borderRadius: 12, border: "1px solid #fed7aa", fontSize: 12 }} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
            </PieChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      <ChartCard title="Charge de Validation par Mois" description={`${validatedThisMonth} demandes validées ce mois`} loading={loadingReqs} empty={validationsByMonth.every((b) => b.value === 0)} emptyText="Pas de demandes sur la période">
        <ResponsiveContainer width="100%" height={280}>
          <BarChart data={validationsByMonth} margin={{ top: 10, right: 16, left: 0, bottom: 10 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
            <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#64748b" }} />
            <YAxis tick={{ fontSize: 11, fill: "#64748b" }} allowDecimals={false} />
            <Tooltip cursor={{ fill: "rgba(232, 119, 34, 0.06)" }} contentStyle={{ borderRadius: 12, border: "1px solid #fed7aa", fontSize: 12 }} />
            <Bar dataKey="value" fill={ORANGE_LIGHT} radius={[8, 8, 0, 0]} name="Demandes" />
          </BarChart>
        </ResponsiveContainer>
      </ChartCard>

      <Card className="enterprise-shadow rounded-2xl border-none">
        <CardHeader className="pb-2">
          <CardTitle className="text-base text-[#E87722]">Employés Actuellement en Mission</CardTitle>
          <CardDescription>Qui est sur le terrain en ce moment</CardDescription>
        </CardHeader>
        <CardContent>
          {(loadingMissions || loadingUsers) ? (
            <Skeleton className="h-24 w-full" />
          ) : employeesOnMission.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-8 text-muted-foreground">
              <Users className="h-8 w-8 mb-2 opacity-30" />
              <p className="text-sm">Aucun employé en mission actuellement</p>
            </div>
          ) : (
            <div className="space-y-2">
              {employeesOnMission.map((e) => (
                <div key={e.id} data-testid={`mission-employee-${e.id}`} className="flex items-center gap-4 p-3 rounded-xl hover:bg-slate-50 transition-colors">
                  <div className="h-10 w-10 rounded-full flex items-center justify-center bg-orange-50 text-[#E87722]">
                    <Briefcase className="h-5 w-5" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium leading-tight truncate">{e.name} <span className="text-muted-foreground font-normal">— {e.department}</span></p>
                    <p className="text-xs text-muted-foreground truncate">Itinéraire : {e.itineraire}</p>
                  </div>
                  <div className="text-xs text-muted-foreground whitespace-nowrap">Depuis le {e.startDate}</div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function KpiCard({ title, value, sub, icon: Icon, urgent, loading }: { title: string; value: any; sub: string; icon: any; urgent?: boolean; loading?: boolean }) {
  return (
    <Card data-testid={`card-kpi-${title}`} className={`enterprise-shadow rounded-2xl border-none overflow-hidden group hover:shadow-lg transition-all duration-300 ${urgent ? "ring-2 ring-orange-300" : ""}`}>
      <CardContent className="p-6">
        <div className="flex items-center justify-between pb-3">
          <p className="text-sm font-medium text-muted-foreground leading-tight">{title}</p>
          <div className={`h-10 w-10 rounded-xl flex items-center justify-center ${urgent ? "bg-orange-100" : "bg-orange-50"} text-[#E87722] group-hover:scale-110 transition-transform duration-300`}>
            <Icon className="h-5 w-5" />
          </div>
        </div>
        <div className="flex flex-col gap-1">
          {loading ? <Skeleton className="h-9 w-24" /> : (
            <span data-testid={`text-kpi-value-${title}`} className="text-3xl font-bold tracking-tight text-foreground">{typeof value === "number" ? value.toLocaleString("fr-FR") : value}</span>
          )}
          <span className="text-xs text-muted-foreground">{sub}</span>
        </div>
      </CardContent>
    </Card>
  );
}

function ChartCard({ title, description, loading, empty, emptyText, children }: { title: string; description: string; loading?: boolean; empty?: boolean; emptyText: string; children: React.ReactNode }) {
  return (
    <Card className="enterprise-shadow rounded-2xl border-none">
      <CardHeader className="pb-2">
        <CardTitle className="text-base text-[#E87722]">{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent>
        {loading ? <Skeleton className="h-[280px] w-full" /> : empty ? (
          <div className="h-[280px] flex items-center justify-center text-sm text-muted-foreground">{emptyText}</div>
        ) : children}
      </CardContent>
    </Card>
  );
}

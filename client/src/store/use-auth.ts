import { create } from 'zustand';
import { getToken, removeToken, setToken } from '@/lib/laravel';

export type Role = 'agent' | 'manager' | 'hr' | 'admin';

export interface LaravelUser {
  id: number;
  nom: string;
  prenom: string;
  email: string;
  role: string;
  sexe: string | null;
  date_naissance: string | null;
  lieu_naissance: string | null;
  telephone: string | null;
  adresse: string | null;
  groupe_sanguin: string | null;
  date_embauche: string | null;
  situation_familiale: string | null;
  fonction_id: number | null;
  structure_id: number | null;
  structure: { id: number; designation: string } | null;
  fonction: { id: number; designation: string } | null;
  solde_conge_annuel?: number | null;
  solde_recuperation?: number | null;
}

export function mapLaravelRole(laravelRole: string): Role {
  if (laravelRole === 'responsable') return 'manager';
  if (laravelRole === 'agent_rh') return 'hr';
  if (laravelRole === 'admin') return 'admin';
  return 'agent';
}

function departmentForRole(role: Role): string {
  if (role === 'hr') return 'Ressources Humaines';
  if (role === 'admin') return 'Administration';
  return 'Département IT';
}

interface AuthState {
  isAuthenticated: boolean;
  role: Role;
  actualRole: Role;
  needsRoleSelection: boolean;
  mustChangePassword: boolean;
  token: string | null;
  user: {
    id: number;
    fullName: string;
    department: string;
    leaveBalance: number;
    usedLeaves: number;
    email: string;
    laravelUser: LaravelUser | null;
  };
  setRole: (role: Role) => void;
  selectViewMode: (mode: Role) => void;
  switchView: () => void;
  loginSuccess: (token: string, laravelUser: LaravelUser) => void;
  startPasswordChange: (token: string) => void;
  completePasswordChange: () => void;
  logout: () => void;
}

const DEFAULT_USER = {
  id: 0,
  fullName: '',
  department: '',
  leaveBalance: 0,
  usedLeaves: 0,
  email: '',
  laravelUser: null,
};

function buildUserFromLaravel(laravelUser: LaravelUser, role: Role) {
  return {
    id: laravelUser.id,
    fullName: `${laravelUser.prenom} ${laravelUser.nom}`.trim(),
    department: departmentForRole(role),
    leaveBalance: laravelUser.solde_conge_annuel ?? 0,
    usedLeaves: laravelUser.solde_recuperation ?? 0,
    email: laravelUser.email,
    laravelUser,
  };
}

const MUST_CHANGE_PASSWORD_KEY = 'portail_rh_must_change_password';

function hydrateFromStorage(): Partial<AuthState> {
  const token = getToken();
  if (!token) return {};
  if (localStorage.getItem(MUST_CHANGE_PASSWORD_KEY) === '1') {
    return {
      isAuthenticated: false,
      mustChangePassword: true,
      token,
    };
  }
  try {
    const raw = localStorage.getItem('portail_rh_user');
    if (!raw) return {};
    const laravelUser: LaravelUser = JSON.parse(raw);
    const role = mapLaravelRole(laravelUser.role);
    return {
      isAuthenticated: true,
      token,
      role,
      actualRole: role,
      needsRoleSelection: role === 'manager' || role === 'hr',
      user: buildUserFromLaravel(laravelUser, role),
    };
  } catch {
    return {};
  }
}

export const useAuth = create<AuthState>((set) => ({
  isAuthenticated: false,
  role: 'agent',
  actualRole: 'agent',
  needsRoleSelection: false,
  mustChangePassword: false,
  token: null,
  user: DEFAULT_USER,
  ...hydrateFromStorage(),

  setRole: (role) =>
    set((state) => ({
      role,
      user: { ...state.user, department: departmentForRole(role) },
    })),

  switchView: () => set({ needsRoleSelection: true }),

  selectViewMode: (mode) =>
    set((state) => ({
      role: mode,
      needsRoleSelection: false,
      user: { ...state.user, department: departmentForRole(mode) },
    })),

  loginSuccess: (token, laravelUser) => {
    const role = mapLaravelRole(laravelUser.role);
    setToken(token);
    localStorage.setItem('portail_rh_user', JSON.stringify(laravelUser));
    localStorage.removeItem(MUST_CHANGE_PASSWORD_KEY);
    set({
      isAuthenticated: true,
      mustChangePassword: false,
      token,
      role,
      actualRole: role,
      needsRoleSelection: role === 'manager' || role === 'hr',
      user: buildUserFromLaravel(laravelUser, role),
    });
  },

  startPasswordChange: (token) => {
    setToken(token);
    localStorage.setItem(MUST_CHANGE_PASSWORD_KEY, '1');
    localStorage.removeItem('portail_rh_user');
    set({
      isAuthenticated: false,
      mustChangePassword: true,
      token,
      role: 'agent',
      actualRole: 'agent',
      needsRoleSelection: false,
      user: DEFAULT_USER,
    });
  },

  completePasswordChange: () => {
    localStorage.removeItem(MUST_CHANGE_PASSWORD_KEY);
    set({ mustChangePassword: false });
  },

  logout: () => {
    removeToken();
    localStorage.removeItem('portail_rh_user');
    localStorage.removeItem(MUST_CHANGE_PASSWORD_KEY);
    set({
      isAuthenticated: false,
      mustChangePassword: false,
      role: 'agent',
      actualRole: 'agent',
      needsRoleSelection: false,
      token: null,
      user: DEFAULT_USER,
    });
  },
}));

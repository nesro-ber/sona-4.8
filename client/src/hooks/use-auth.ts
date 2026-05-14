import { useMutation } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { useAuth, type LaravelUser } from "@/store/use-auth";
import { useToast } from "@/hooks/use-toast";
import { laravelRequest } from "@/lib/laravel";
import { queryClient } from "@/lib/queryClient";

function silentPrefetch(queryKey: string[], path: string) {
  queryClient.prefetchQuery({
    queryKey,
    queryFn: async () => {
      const res = await laravelRequest('GET', path);
      if (!res.ok) return [];
      const data = await res.json();
      return Array.isArray(data) ? data : (data.data ?? []);
    },
    staleTime: 30 * 1000,
  }).catch(() => {});
}

function prefetchAfterLogin() {
  silentPrefetch(['laravel:notifications'], '/api/notifications');
  silentPrefetch(['laravel:demandes', 'mine'], '/api/demandes');
  silentPrefetch(['laravel:missions'], '/api/missions');
}

type LoginResult =
  | { kind: 'force_password_change'; token: string }
  | { kind: 'authenticated'; token: string; user: LaravelUser };

export function useLogin() {
  const { loginSuccess, startPasswordChange } = useAuth();
  const { toast } = useToast();
  const [, navigate] = useLocation();

  return useMutation({
    mutationFn: async ({ email, password }: { email: string; password: string }): Promise<LoginResult> => {
      const res = await laravelRequest('POST', '/api/login', { email, password });

      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body?.message ?? "Email ou mot de passe incorrect.");
      }

      const data = await res.json();

      if (data?.force_password_change && typeof data.token === 'string') {
        return { kind: 'force_password_change', token: data.token };
      }

      return {
        kind: 'authenticated',
        token: data.token as string,
        user: data.user as LaravelUser,
      };
    },
    onSuccess: (data) => {
      queryClient.clear();
      if (data.kind === 'force_password_change') {
        startPasswordChange(data.token);
        navigate("/change-password");
      } else {
        loginSuccess(data.token, data.user);
        prefetchAfterLogin();
        navigate("/");
      }
    },
    onError: (err: Error) => {
      toast({
        title: "Connexion refusée",
        description: err.message,
        variant: "destructive",
      });
    },
  });
}

export function useChangePasswordFirstTime() {
  const { completePasswordChange, loginSuccess, logout } = useAuth();
  const { toast } = useToast();
  const [, navigate] = useLocation();

  return useMutation({
    mutationFn: async ({ password, password_confirmation }: { password: string; password_confirmation: string }) => {
      const res = await laravelRequest('POST', '/api/change-password-first-time', {
        password,
        password_confirmation,
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        let msg = body?.message ?? 'Échec du changement de mot de passe';
        if (body?.errors && typeof body.errors === 'object') {
          const first = Object.values(body.errors)[0];
          if (Array.isArray(first) && typeof first[0] === 'string') msg = first[0];
        }
        throw new Error(msg);
      }
      const data = await res.json().catch(() => ({}));
      let user: LaravelUser | null = (data?.user as LaravelUser | undefined) ?? null;
      if (!user) {
        const meRes = await laravelRequest('GET', '/api/user');
        if (meRes.ok) {
          const me = await meRes.json().catch(() => null);
          user = (me?.user ?? me) as LaravelUser | null;
        }
      }
      return { user };
    },
    onSuccess: ({ user }) => {
      const token = useAuth.getState().token;
      completePasswordChange();
      if (token && user) {
        loginSuccess(token, user);
        toast({ title: "Mot de passe mis à jour", description: "Bienvenue !" });
        navigate("/");
      } else {
        logout();
        toast({
          title: "Mot de passe mis à jour",
          description: "Veuillez vous reconnecter avec votre nouveau mot de passe.",
        });
        navigate("/");
      }
    },
    onError: (err: Error) => {
      toast({
        title: "Erreur",
        description: err.message,
        variant: "destructive",
      });
    },
  });
}

export function useLogout() {
  const { logout, token } = useAuth();
  const [, navigate] = useLocation();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async () => {
      if (token) {
        await laravelRequest('POST', '/api/logout').catch(() => {});
      }
    },
    onSuccess: () => {
      logout();
      queryClient.clear();
      navigate("/login");
    },
    onError: () => {
      logout();
      queryClient.clear();
      navigate("/login");
      toast({ title: "Déconnexion effectuée", variant: "default" });
    },
  });
}

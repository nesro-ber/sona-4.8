import { Bell, FileText, RefreshCw, Check, Trash2 } from "lucide-react";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/store/use-auth";
import { useNotifications, useMarkNotificationRead, useDeleteNotification, useMarkAllNotificationsRead } from "@/hooks/use-api";
import { useState } from "react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { ScrollArea } from "@/components/ui/scroll-area";
import { formatDistanceToNow } from "date-fns";
import { fr } from "date-fns/locale";

const ROLE_LABELS: Record<string, string> = {
  agent:   "Agent",
  manager: "Responsable",
  hr:      "RH",
  admin:   "Admin",
};

export function Header() {
  const { user, role, actualRole, switchView } = useAuth();
  const { data: notifications } = useNotifications();
  const markRead = useMarkNotificationRead();
  const markAllRead = useMarkAllNotificationsRead();
  const deleteNotif = useDeleteNotification();
  const [showAll, setShowAll] = useState(false);
  const unreadCount = notifications?.filter(n => !n.isRead).length || 0;
  const PREVIEW_COUNT = 5;
  const visibleNotifications = showAll ? (notifications ?? []) : (notifications ?? []).slice(0, PREVIEW_COUNT);
  const hasMore = (notifications?.length ?? 0) > PREVIEW_COUNT;

  const isViewingAsAgent = actualRole !== 'agent' && role === 'agent';

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-4 border-b bg-white/80 px-6 backdrop-blur-md shadow-sm">
      <SidebarTrigger className="hover-elevate" />

      <div className="flex-1" />

      <div className="flex items-center gap-3">
        {isViewingAsAgent ? (
          <div className="flex items-center gap-2">
            <span
              data-testid="badge-role"
              className="flex items-center gap-2 px-3 py-1 rounded-full border text-xs font-semibold bg-blue-100 text-blue-700 border-blue-200"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-current opacity-70" />
              Vue Agent
            </span>
            <Button
              variant="ghost"
              size="sm"
              onClick={switchView}
              data-testid="button-switch-view"
              className="h-7 px-2.5 rounded-full text-xs text-[#FF6600] hover:bg-orange-50 border border-orange-200 gap-1.5"
            >
              <RefreshCw className="h-3 w-3" />
              Changer de vue
            </Button>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <span
              data-testid="badge-role"
              className="flex items-center gap-2 px-3 py-1 rounded-full border text-xs font-semibold bg-orange-100 text-[#FF6600] border-orange-200"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-current opacity-70" />
              {ROLE_LABELS[role] ?? role}
            </span>
            {actualRole !== 'agent' && actualRole !== 'admin' && (
              <Button
                variant="ghost"
                size="sm"
                onClick={switchView}
                data-testid="button-switch-view"
                className="h-7 px-2.5 rounded-full text-xs text-slate-500 hover:bg-slate-100 border border-slate-200 gap-1.5"
              >
                <RefreshCw className="h-3 w-3" />
                Changer de vue
              </Button>
            )}
          </div>
        )}

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="relative text-slate-500 hover:text-primary rounded-full hover:bg-slate-100 transition-colors">
              <Bell className="h-5 w-5" />
              {unreadCount > 0 && (
                <span className="absolute top-2 right-2.5 h-2 w-2 rounded-full bg-primary ring-2 ring-white" />
              )}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-80 mt-2 rounded-xl p-0 overflow-hidden">
            <DropdownMenuLabel className="p-4 bg-slate-50 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="font-bold">Notifications</span>
                {unreadCount > 0 && <span className="bg-primary text-white text-[10px] px-2 py-0.5 rounded-full shrink-0">{unreadCount} nouvelles</span>}
              </div>
              {unreadCount > 0 && (
                <button
                  data-testid="button-mark-all-read"
                  onClick={(e) => {
                    e.stopPropagation();
                    const unreadIds = (notifications ?? []).filter(n => !n.isRead).map(n => n.id);
                    markAllRead.mutate(unreadIds);
                  }}
                  disabled={markAllRead.isPending}
                  className="text-[11px] font-medium text-primary hover:text-primary/80 hover:underline underline-offset-2 shrink-0 disabled:opacity-50 transition-colors"
                >
                  Tout lire
                </button>
              )}
            </DropdownMenuLabel>
            <DropdownMenuSeparator className="m-0" />
            <ScrollArea className={showAll ? "max-h-[520px]" : "h-[350px]"}>
              {notifications && notifications.length > 0 ? (
                <div className="flex flex-col">
                  {visibleNotifications.map((n) => (
                    <div key={n.id} className={`p-4 border-b last:border-0 transition-colors ${!n.isRead ? 'bg-primary/5' : 'hover:bg-slate-50'}`}>
                      <div className="flex gap-3 items-start">
                        <div className={`h-8 w-8 rounded-full flex items-center justify-center shrink-0 ${!n.isRead ? 'bg-primary text-white' : 'bg-slate-100 text-slate-500'}`}>
                          <FileText className="h-4 w-4" />
                        </div>
                        <div className="flex flex-col gap-1 flex-1 min-w-0">
                          <p className={`text-sm leading-snug ${!n.isRead ? 'font-semibold' : 'text-slate-600'}`}>
                            {n.message}
                          </p>
                          <span className="text-[10px] text-muted-foreground uppercase font-bold tracking-wider">
                            {n.createdAt && !isNaN(new Date(n.createdAt).getTime())
                              ? formatDistanceToNow(new Date(n.createdAt), { addSuffix: true, locale: fr })
                              : ''}
                          </span>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          {!n.isRead && (
                            <button
                              data-testid={`button-mark-read-${n.id}`}
                              onClick={(e) => { e.stopPropagation(); markRead.mutate(n.id); }}
                              className="h-6 w-6 rounded-full flex items-center justify-center text-slate-400 hover:text-green-600 hover:bg-green-50 transition-colors"
                              title="Marquer comme lu"
                            >
                              <Check className="h-3.5 w-3.5" />
                            </button>
                          )}
                          <button
                            data-testid={`button-delete-notif-${n.id}`}
                            onClick={(e) => { e.stopPropagation(); deleteNotif.mutate(n.id); }}
                            className="h-6 w-6 rounded-full flex items-center justify-center text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                            title="Supprimer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-8 text-center">
                  <Bell className="h-8 w-8 text-slate-200 mx-auto mb-2" />
                  <p className="text-sm text-muted-foreground">Aucune notification pour le moment</p>
                </div>
              )}
            </ScrollArea>
            <DropdownMenuSeparator className="m-0" />
            <div className="p-2 bg-slate-50 text-center">
              {hasMore && (
                <Button
                  variant="ghost"
                  data-testid="button-voir-tout"
                  onClick={() => setShowAll(prev => !prev)}
                  className="text-xs text-primary font-bold w-full h-8"
                >
                  {showAll ? "Réduire" : `Voir tout (${notifications?.length})`}
                </Button>
              )}
            </div>
          </DropdownMenuContent>
        </DropdownMenu>

        <div data-testid="header-user-info" className="flex items-center gap-2">
          <Avatar className="h-9 w-9 border-2 border-primary/20">
            <AvatarFallback className="bg-gradient-to-br from-primary to-[#ff9955] text-white font-semibold text-sm">
              {user.fullName.split(' ').map(n => n[0]).join('')}
            </AvatarFallback>
          </Avatar>
          <div className="flex flex-col leading-tight">
            <span className="text-sm font-semibold text-slate-800">{user.fullName}</span>
            <span className="text-[11px] text-muted-foreground">{user.department}</span>
          </div>
        </div>
      </div>
    </header>
  );
}

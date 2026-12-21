"use client";

import { useDeferredValue, useState } from "react";
import {
  CheckIcon,
  KeyRoundIcon,
  PencilIcon,
  SearchIcon,
  Trash2Icon,
  TriangleAlertIcon,
  UserPlusIcon,
  UsersIcon,
  XIcon,
} from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/page-header";
import { UserFormDialog } from "@/components/users/user-form-dialog";
import { UserPasswordDialog } from "@/components/users/user-password-dialog";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  approvePendingRegistration,
  deleteUser,
  getApiErrorMessage,
  rejectPendingRegistration,
} from "@/lib/api";
import { formatDate } from "@/lib/format";
import {
  usePendingRegistrations,
  useUsers,
} from "@/lib/hooks";
import type { AppUser, UserRole } from "@/lib/types";
import { cn } from "@/lib/utils";

const STATUS_FILTER_OPTIONS = [
  { label: "Todos los estados", value: "all" },
  { label: "Activos", value: "active" },
  { label: "Inactivos", value: "inactive" },
];

function getInitials(value: string): string {
  const parts = value.trim().split(/[\s_]+/).filter(Boolean);
  if (parts.length === 0) return "US";
  return parts
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

function RoleBadge({ role }: { role: UserRole }) {
  return (
    <Badge
      variant="outline"
      className={cn(
        "border-transparent",
        role === "Administrador"
          ? "bg-brand/12 text-brand"
          : "bg-panel text-muted-foreground",
      )}
    >
      {role}
    </Badge>
  );
}

function UserStatusBadge({ status }: { status: number }) {
  return (
    <Badge
      variant="outline"
      className={cn(
        "border-transparent",
        status === 1
          ? "bg-success/12 text-success"
          : "bg-warning/12 text-warning",
      )}
    >
      {status === 1 ? "Activo" : "Inactivo"}
    </Badge>
  );
}

export function UsersView() {
  const { data: usersPage, isLoading, error } = useUsers();
  const { data: pendingPage } = usePendingRegistrations();
  const users = usersPage?.data ?? [];
  const pending = pendingPage?.data ?? [];

  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);
  const [statusFilter, setStatusFilter] = useState("all");

  const [busyPendingId, setBusyPendingId] = useState<number | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<AppUser | null>(null);
  const [resetTarget, setResetTarget] = useState<AppUser | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AppUser | null>(null);
  const [deleting, setDeleting] = useState(false);

  const query = deferredSearch.trim().toLowerCase();
  const filteredUsers = users.filter((user) => {
    const matchesQuery =
      !query ||
      user.username.toLowerCase().includes(query) ||
      user.email.toLowerCase().includes(query);
    const matchesStatus =
      statusFilter === "all" ||
      (statusFilter === "active" && user.status === 1) ||
      (statusFilter === "inactive" && user.status === 0);
    return matchesQuery && matchesStatus;
  });

  function openCreate() {
    setEditingUser(null);
    setFormOpen(true);
  }

  function openEdit(user: AppUser) {
    setEditingUser(user);
    setFormOpen(true);
  }

  async function handleApprove(id: number, username: string, email: string) {
    if (busyPendingId !== null) return;
    setBusyPendingId(id);
    try {
      await approvePendingRegistration(id, email);
      toast.success(`Solicitud de ${username} aprobada. Usuario creado.`);
    } catch (caught) {
      toast.error(getApiErrorMessage(caught));
    } finally {
      setBusyPendingId(null);
    }
  }

  async function handleReject(id: number, username: string) {
    if (busyPendingId !== null) return;
    setBusyPendingId(id);
    try {
      await rejectPendingRegistration(id);
      toast.success(`Solicitud de ${username} rechazada.`);
    } catch (caught) {
      toast.error(getApiErrorMessage(caught));
    } finally {
      setBusyPendingId(null);
    }
  }

  async function handleDelete() {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    try {
      const result = await deleteUser(deleteTarget.id);
      toast.success(result.message ?? "Usuario eliminado correctamente.");
      setDeleteTarget(null);
    } catch (caught) {
      toast.error(getApiErrorMessage(caught));
    } finally {
      setDeleting(false);
    }
  }

  const initialLoading = isLoading && !usersPage;

  return (
    <div className="flex min-w-0 flex-col gap-5">
      <PageHeader
        title="Administración de usuarios"
        description="Aprobá solicitudes de cuenta y administrá los usuarios del sistema."
        actions={
          <Button
            type="button"
            size="lg"
            className="h-9 gap-2 px-3"
            onClick={openCreate}
          >
            <UserPlusIcon data-icon="inline-start" />
            Nuevo usuario
          </Button>
        }
      />

      {error ? (
        <Alert variant="destructive" className="border-danger/30 bg-danger/10">
          <TriangleAlertIcon />
          <AlertTitle>No se pudieron cargar los usuarios</AlertTitle>
          <AlertDescription>{getApiErrorMessage(error)}</AlertDescription>
        </Alert>
      ) : null}

      <Card className="min-w-0 gap-0 border border-border bg-card py-0 ring-0">
        <CardHeader className="border-b border-border px-4 py-3.5 sm:px-5">
          <div className="flex flex-wrap items-center gap-2">
            <UserPlusIcon className="size-4 text-warning" aria-hidden />
            <CardTitle className="text-base font-semibold text-foreground">
              Solicitudes pendientes
            </CardTitle>
            {pending.length > 0 ? (
              <Badge
                variant="outline"
                className="border-transparent bg-warning/12 text-warning tabular-nums"
              >
                {pending.length}
              </Badge>
            ) : null}
          </div>
          <CardDescription className="text-sm text-pretty text-muted-foreground">
            Cuentas nuevas que esperan aprobación de un administrador. Al
            aprobar una solicitud se crea un usuario activo.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          {pending.length === 0 ? (
            <p className="px-4 py-6 text-center text-sm text-muted-foreground sm:px-5">
              No hay solicitudes pendientes.
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {pending.map((application) => {
                const busy = busyPendingId === application.id;
                return (
                  <li
                    key={application.id}
                    className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5"
                  >
                    <div className="flex min-w-0 items-start gap-3">
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-warning/12 text-xs font-semibold text-warning">
                        {getInitials(application.username)}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-foreground">
                          {application.username}
                        </p>
                        <p className="truncate text-sm text-muted-foreground">
                          {application.email}
                        </p>
                        <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
                          Solicitada el {formatDate(application.created_at, true)}
                        </p>
                      </div>
                    </div>
                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      <Button
                        type="button"
                        size="lg"
                        className="h-9 gap-2 px-3"
                        onClick={() =>
                          void handleApprove(
                            application.id,
                            application.username,
                            application.email,
                          )
                        }
                        disabled={busy}
                      >
                        <CheckIcon data-icon="inline-start" />
                        Aprobar
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="lg"
                        className="h-9 gap-2 border-line-strong bg-glass px-3 text-danger hover:bg-danger/10 hover:text-danger"
                        onClick={() =>
                          void handleReject(application.id, application.username)
                        }
                        disabled={busy}
                      >
                        <XIcon data-icon="inline-start" />
                        Rechazar
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card className="min-w-0 border border-border bg-card p-3 ring-0 sm:p-4">
        <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative min-w-0 flex-1">
            <SearchIcon
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden
            />
            <Input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Buscar por usuario o correo…"
              aria-label="Buscar usuarios"
              className="h-9 border-line-strong bg-glass pl-9"
            />
          </div>
          <Select
            items={STATUS_FILTER_OPTIONS}
            value={statusFilter}
            onValueChange={(value) => {
              if (value) setStatusFilter(value);
            }}
          >
            <SelectTrigger
              aria-label="Filtrar por estado"
              className="h-9 w-full border-line-strong bg-glass sm:w-[190px]"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                {STATUS_FILTER_OPTIONS.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
        </div>
      </Card>

      <Card className="min-w-0 gap-0 overflow-hidden border border-border bg-card py-0 ring-0">
        {initialLoading ? (
          <div className="flex flex-col gap-3 p-4 sm:p-5">
            {[0, 1, 2, 3].map((index) => (
              <div key={index} className="flex items-center gap-4">
                <Skeleton className="h-8 w-8 rounded-full" />
                <Skeleton className="h-5 w-40" />
                <Skeleton className="h-5 w-24" />
                <Skeleton className="ml-auto h-7 w-24" />
              </div>
            ))}
          </div>
        ) : filteredUsers.length === 0 ? (
          <div className="flex flex-col items-center gap-2 px-4 py-10 text-center">
            <span className="flex size-11 items-center justify-center rounded-xl bg-panel text-muted-foreground">
              <UsersIcon className="size-5" aria-hidden />
            </span>
            <p className="text-sm font-medium text-foreground">
              {users.length === 0
                ? "Todavía no hay usuarios"
                : "No hay usuarios que coincidan con los filtros"}
            </p>
            <p className="max-w-sm text-sm text-pretty text-muted-foreground">
              {users.length === 0
                ? "Creá el primer usuario para empezar a administrar el sistema."
                : "Probá con otro término de búsqueda o cambiá el filtro de estado."}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <Table className="min-w-[720px]">
              <TableHeader className="bg-panel">
                <TableRow className="border-border hover:bg-transparent">
                  <TableHead className="w-[52px] py-2.5 pl-4 text-muted-foreground sm:pl-5">
                    #
                  </TableHead>
                  <TableHead className="py-2.5 text-muted-foreground">
                    Usuario
                  </TableHead>
                  <TableHead className="py-2.5 text-muted-foreground">
                    Correo
                  </TableHead>
                  <TableHead className="py-2.5 text-muted-foreground">
                    Rol
                  </TableHead>
                  <TableHead className="py-2.5 text-muted-foreground">
                    Estado
                  </TableHead>
                  <TableHead className="py-2.5 text-muted-foreground">
                    Creado
                  </TableHead>
                  <TableHead className="py-2.5 pr-4 text-right text-muted-foreground sm:pr-5">
                    Acciones
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredUsers.map((user) => (
                  <TableRow key={user.id} className="border-border hover:bg-glass">
                    <TableCell className="py-3 pl-4 text-sm text-muted-foreground tabular-nums sm:pl-5">
                      {user.id}
                    </TableCell>
                    <TableCell className="py-3">
                      <div className="flex items-center gap-2.5">
                        <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/20 text-xs font-semibold text-foreground">
                          {getInitials(user.username)}
                        </span>
                        <span className="text-sm font-medium text-foreground">
                          {user.username}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell className="py-3 text-sm text-muted-foreground">
                      {user.email}
                    </TableCell>
                    <TableCell className="py-3">
                      <RoleBadge role={user.role} />
                    </TableCell>
                    <TableCell className="py-3">
                      <UserStatusBadge status={user.status} />
                    </TableCell>
                    <TableCell className="py-3 text-sm whitespace-nowrap text-muted-foreground tabular-nums">
                      {formatDate(user.created_at)}
                    </TableCell>
                    <TableCell className="py-3 pr-4 sm:pr-5">
                      <div className="flex items-center justify-end gap-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`Editar usuario ${user.username}`}
                          title="Editar usuario"
                          onClick={() => openEdit(user)}
                          className="text-muted-foreground hover:text-foreground"
                        >
                          <PencilIcon />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`Restablecer contraseña de ${user.username}`}
                          title="Restablecer contraseña"
                          onClick={() => setResetTarget(user)}
                          className="text-muted-foreground hover:text-foreground"
                        >
                          <KeyRoundIcon />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`Eliminar usuario ${user.username}`}
                          title="Eliminar usuario"
                          onClick={() => setDeleteTarget(user)}
                          className="text-muted-foreground hover:text-danger"
                        >
                          <Trash2Icon />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </Card>

      {formOpen ? (
        <UserFormDialog
          key={editingUser?.id ?? "new"}
          user={editingUser}
          onClose={() => setFormOpen(false)}
        />
      ) : null}

      {resetTarget ? (
        <UserPasswordDialog
          key={resetTarget.id}
          user={resetTarget}
          onClose={() => setResetTarget(null)}
        />
      ) : null}

      <Dialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open && !deleting) setDeleteTarget(null);
        }}
      >
        <DialogContent
          showCloseButton={false}
          className="flex w-[calc(100%-1.5rem)] max-w-[calc(100%-1.5rem)] flex-col gap-0 overflow-hidden border border-line-strong bg-card p-0 text-card-foreground sm:max-w-md"
        >
          <DialogHeader className="border-b border-border px-4 py-3.5 sm:px-5">
            <DialogTitle className="text-base font-semibold text-foreground">
              ¿Eliminar usuario?
            </DialogTitle>
            <DialogDescription className="text-sm text-pretty text-muted-foreground">
              Se eliminará la cuenta de{" "}
              <span className="font-medium text-foreground">
                {deleteTarget?.username}
              </span>{" "}
              ({deleteTarget?.email}). Esta acción no se puede deshacer.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="mx-0 mb-0 gap-2 rounded-b-xl border-t border-border bg-card px-4 py-3 sm:justify-end sm:px-5">
            <Button
              type="button"
              variant="outline"
              size="lg"
              className="h-10 border-line-strong bg-glass sm:min-w-28"
              onClick={() => setDeleteTarget(null)}
              disabled={deleting}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              variant="destructive"
              size="lg"
              className="h-10 gap-2 sm:min-w-40"
              onClick={() => void handleDelete()}
              disabled={deleting}
            >
              <Trash2Icon data-icon="inline-start" />
              {deleting ? "Eliminando…" : "Eliminar usuario"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

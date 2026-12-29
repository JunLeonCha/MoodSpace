import { inject } from "@angular/core";
import {
  CanActivateFn,
  CanDeactivateFn,
  Router,
  Routes,
} from "@angular/router";
import { Api } from "./core/api";
const auth: CanActivateFn = async () => {
  const api = inject(Api),
    router = inject(Router);
  const session = await api.session();
  return session || api.isLocal ? true : router.createUrlTree(["/login"]);
};
const accountScreen: CanActivateFn = () => {
  const api = inject(Api),
    router = inject(Router);
  return api.isLocal ? router.createUrlTree(["/app/projects"]) : true;
};
const leave: CanDeactivateFn<{ hasUnsaved: () => boolean }> = (component) =>
  !component.hasUnsaved() ||
  confirm("Des modifications ne sont pas sauvegardées. Quitter ce board ?");
export const routes: Routes = [
  {
    path: "login",
    canActivate: [accountScreen],
    loadComponent: () =>
      import("./features/auth/auth.page").then((m) => m.AuthPage),
  },
  {
    path: "register",
    canActivate: [accountScreen],
    loadComponent: () =>
      import("./features/auth/auth.page").then((m) => m.AuthPage),
  },
  {
    path: "s/:token",
    loadComponent: () =>
      import("./features/public/public.page").then((m) => m.PublicPage),
  },
  {
    path: "app/boards/:boardId/members",
    canActivate: [auth],
    loadComponent: () =>
      import("./features/members/members.page").then((m) => m.MembersPage),
  },
  {
    path: "app/boards/:boardId",
    canActivate: [auth],
    canDeactivate: [leave],
    loadComponent: () =>
      import("./features/editor/editor.page").then((m) => m.EditorPage),
  },
  {
    path: "app",
    canActivate: [auth],
    loadComponent: () =>
      import("./features/projects/projects.page").then((m) => m.ProjectsPage),
    children: [
      {
        path: "projects/:projectId",
        loadComponent: () =>
          import("./features/projects/gallery").then((m) => m.Gallery),
      },
      {
        path: "projects",
        loadComponent: () =>
          import("./features/projects/gallery").then((m) => m.Gallery),
      },
      {
        path: "shared",
        loadComponent: () =>
          import("./features/projects/gallery").then((m) => m.Gallery),
      },
      {
        path: "settings",
        loadComponent: () =>
          import("./features/auth/settings.page").then((m) => m.SettingsPage),
      },
    ],
  },
  { path: "**", redirectTo: "app/projects" },
];

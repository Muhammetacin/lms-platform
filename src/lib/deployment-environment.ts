/** True when any deployment marker says production. NODE_ENV is not checked: staging also runs with NODE_ENV=production. */
export function isProductionDeployment(environment: Readonly<Record<string, string | undefined>>): boolean {
  return [environment.APP_ENV, environment.DEPLOYMENT_ENV, environment.ENVIRONMENT, environment.VERCEL_ENV, environment.RAILWAY_ENVIRONMENT_NAME]
    .some((value) => /^(prod|production)$/i.test(value?.trim() ?? ""));
}

import "server-only";
import type { EmployeeStore } from "./employee-management-core";
import type { EmployeeProfileStore } from "./employee-profile-core";
import { createPrismaEmployeeManagementStore } from "./employee-management-prisma-store";

const storeForRequest = async () => {
  const { db } = await import("@/lib/db");
  return createPrismaEmployeeManagementStore(db);
};

export const employeeManagementStore: EmployeeStore & EmployeeProfileStore = {
  async list(organizationId, ownUserId) {
    return (await storeForRequest()).list(organizationId, ownUserId);
  },
  async get(organizationId, employeeId, ownUserId) {
    return (await storeForRequest()).get(organizationId, employeeId, ownUserId);
  },
  async getProfile(organizationId, employeeId, ownUserId) {
    return (await storeForRequest()).getProfile(organizationId, employeeId, ownUserId);
  },
  async create(organizationId, email, name, actorUserId) {
    return (await storeForRequest()).create(organizationId, email, name, actorUserId);
  },
  async updateName(organizationId, employeeId, name, actorUserId) {
    return (await storeForRequest()).updateName(organizationId, employeeId, name, actorUserId);
  },
  async updateProfile(organizationId, employeeId, update, actorUserId) {
    return (await storeForRequest()).updateProfile(organizationId, employeeId, update, actorUserId);
  },
  async deactivate(organizationId, employeeId, actorUserId) {
    return (await storeForRequest()).deactivate(organizationId, employeeId, actorUserId);
  },
  async reactivate(organizationId, employeeId, actorUserId) {
    return (await storeForRequest()).reactivate(organizationId, employeeId, actorUserId);
  },
  async delete(organizationId, employeeId, actorUserId) {
    return (await storeForRequest()).delete(organizationId, employeeId, actorUserId);
  },
};

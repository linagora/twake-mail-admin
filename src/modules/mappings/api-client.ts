import { apiClient } from "@/lib/apiClient";
import { GetMappingsResponseType } from "./types";

export const getMappings = async (): Promise<GetMappingsResponseType> => {
  const response = await apiClient.get<any, GetMappingsResponseType>("/mappings");
  return response;
};

export const createAddressMapping = async (
  source: string,
  destination: string
): Promise<void> => {
  await apiClient.post(
    `/mappings/address/${encodeURIComponent(source)}/targets/${encodeURIComponent(destination)}`
  );
};

export const deleteAddressMapping = async (
  source: string,
  destination: string
): Promise<void> => {
  await apiClient.delete(
    `/mappings/address/${encodeURIComponent(source)}/targets/${encodeURIComponent(destination)}`
  );
};

export const deleteAliasMapping = async (
  aliasSource: string,
  userAddress: string
): Promise<void> => {
  await apiClient.delete(
    `/address/aliases/${encodeURIComponent(userAddress)}/sources/${encodeURIComponent(aliasSource)}`
  );
};

export const deleteForwardMapping = async (
  userAddress: string,
  targetAddress: string
): Promise<void> => {
  await apiClient.delete(
    `/address/forwards/${encodeURIComponent(userAddress)}/targets/${encodeURIComponent(targetAddress)}`
  );
};

export const deleteGroupMapping = async (
  groupAddress: string,
  memberAddress: string
): Promise<void> => {
  await apiClient.delete(
    `/address/groups/${encodeURIComponent(groupAddress)}/${encodeURIComponent(memberAddress)}`
  );
};

export const createDomainMapping = async (
  sourceDomain: string,
  destinationDomain: string
): Promise<void> => {
  await apiClient.put(
    `/domainMappings/${encodeURIComponent(sourceDomain)}`,
    destinationDomain,
    { headers: { "Content-Type": "text/plain" } }
  );
};

export const deleteDomainMapping = async (
  sourceDomain: string,
  destinationDomain: string
): Promise<void> => {
  await apiClient.delete(`/domainMappings/${encodeURIComponent(sourceDomain)}`, {
    data: destinationDomain,
    headers: { "Content-Type": "text/plain" },
  });
};

// A domain alias is removed from the domain it points to: /domainMappings only removes "Domain" mappings
export const deleteDomainAliasMapping = async (
  aliasDomain: string,
  domain: string
): Promise<void> => {
  await apiClient.delete(`/domains/${encodeURIComponent(domain)}/aliases/${encodeURIComponent(aliasDomain)}`);
};

export const createRegexMapping = async (
  mappingSource: string,
  regex: string
): Promise<void> => {
  await apiClient.post(
    `/mappings/regex/${encodeURIComponent(mappingSource)}/targets/${encodeURIComponent(regex)}`
  );
};

export const deleteRegexMapping = async (
  mappingSource: string,
  regex: string
): Promise<void> => {
  await apiClient.delete(
    `/mappings/regex/${encodeURIComponent(mappingSource)}/targets/${encodeURIComponent(regex)}`
  );
};

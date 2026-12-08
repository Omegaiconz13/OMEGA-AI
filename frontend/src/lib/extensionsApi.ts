import { request } from "@/lib/api";

/**
 * External MCP servers, skills and connector plugins.
 *
 * Kept out of ``lib/api.ts`` so a settings surface only grows its own module,
 * matching ``journalApi`` and ``officeApi``.
 */

export interface ExtensionMcpServer {
  name: string;
  transport: "stdio" | "sse" | "streamableHttp";
  command: string;
  args: string[];
  url: string;
  enabled_tools: string[];
  tool_timeout: number;
  env_keys: string[];
  header_keys: string[];
  has_auth: boolean;
}

export interface ExtensionSkill {
  name: string;
  description: string;
  category: string;
  source: "bundled" | "user";
}

export interface ExtensionPlugin {
  label: string;
  profile_id: string;
  connector: string;
  auth_type: string;
  directory: string;
  credential_fields: { name: string; label: string; secret: boolean; required: boolean }[];
}

export interface ExtensionsResponse {
  config_path: string;
  writable: boolean;
  config_error: string | null;
  mcp_servers: ExtensionMcpServer[];
  skills: ExtensionSkill[];
  skills_directory: string;
  plugins: ExtensionPlugin[];
  plugin_errors: { directory: string; error: string }[];
  plugin_directory: string;
  mcp_plugin: {
    command: string;
    transport: "stdio";
    config: Record<string, unknown>;
  };
}

export interface McpServerInput {
  transport: "stdio" | "sse" | "streamableHttp";
  command: string;
  args: string[];
  url: string;
  env: Record<string, string>;
  headers: Record<string, string>;
  enabled_tools: string[];
  tool_timeout: number;
}

export const getExtensions = (): Promise<ExtensionsResponse> =>
  request<ExtensionsResponse>("/api/extensions");

export const upsertMcpServer = (
  name: string,
  payload: McpServerInput,
): Promise<ExtensionsResponse> =>
  request<ExtensionsResponse>(`/api/extensions/mcp-servers/${encodeURIComponent(name)}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });

export const deleteMcpServer = (name: string): Promise<ExtensionsResponse> =>
  request<ExtensionsResponse>(`/api/extensions/mcp-servers/${encodeURIComponent(name)}`, {
    method: "DELETE",
  });

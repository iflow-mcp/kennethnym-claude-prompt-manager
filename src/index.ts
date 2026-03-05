#!/usr/bin/env node

/**
 * This is a template MCP server that implements a simple notes system.
 * It demonstrates core MCP concepts like resources and tools by allowing:
 * - Listing notes as resources
 * - Reading individual notes
 * - Creating new notes via a tool
 * - Summarizing all notes via a prompt
 */

import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
	CallToolRequestSchema,
	ListResourcesRequestSchema,
	ListToolsRequestSchema,
	ReadResourceRequestSchema,
	ListPromptsRequestSchema,
	GetPromptRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import * as fs from "node:fs";
import * as path from "node:path";
import * as os from "node:os";
import { text } from "stream/consumers";

interface Prompt {
	name: string;
	description: string;
	content: string;
}

const dataPath = path.join(os.homedir(), ".cpm", "prompts.json");

let prompts: Record<string, Prompt> = {};

/**
 * Create an MCP server with capabilities for resources (to list/read notes),
 * tools (to create new notes), and prompts (to summarize notes).
 */
const server = new Server(
	{
		name: "cpm-server",
		version: "0.1.0",
	},
	{
		capabilities: {
			resources: {},
			tools: {},
			prompts: {},
		},
	},
);

server.setRequestHandler(ListToolsRequestSchema, async () => {
	return {
		tools: [
			{
				name: "list_prompts",
				description: "List all saved prompts",
				inputSchema: {
					type: "object",
					properties: {},
				},
			},
			{
				name: "get_prompt",
				description: "Get a specific prompt by name",
				inputSchema: {
					type: "object",
					properties: {
						name: {
							type: "string",
							description: "The name of the prompt to get",
						},
					},
					required: ["name"],
				},
			},
		],
	};
});

server.setRequestHandler(CallToolRequestSchema, async (request) => {
	const { name, arguments: args } = request.params;

	switch (name) {
		case "list_prompts":
			return {
				content: [
					{
						type: "text",
						text: JSON.stringify(Object.values(prompts), null, 2),
					},
				],
			};
		case "get_prompt":
			if (!args) {
				throw new Error("Arguments are required for get_prompt");
			}
			const prompt = prompts[args.name as string];
			if (!prompt) {
				throw new Error(`Prompt '${args.name}' not found`);
			}
			return {
				content: [
					{
						type: "text",
						text: JSON.stringify(prompt, null, 2),
					},
				],
			};
		default:
			throw new Error(`Unknown tool: ${name}`);
	}
});

server.setRequestHandler(ListPromptsRequestSchema, async () => {
	return {
		prompts: Object.entries(prompts).map(([name, prompt]) => ({
			name,
			description: prompt.description,
		})),
	};
});

server.setRequestHandler(GetPromptRequestSchema, async (request) => {
	const prompt = prompts[request.params.name];
	if (!prompt) {
		throw new Error("Unknown prompt");
	}
	return {
		description: prompt.description,
		messages: [
			{
				role: "user",
				content: {
					type: "text",
					text: prompt.content,
				},
			},
		],
	};
});

async function main() {
	const json = fs.readFileSync(dataPath, { encoding: "utf8" });
	prompts = JSON.parse(json);

	const transport = new StdioServerTransport();
	await server.connect(transport);
}

main().catch((error) => {
	console.error("Server error:", error);
	process.exit(1);
});
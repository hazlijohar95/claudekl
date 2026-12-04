import { bindings, defineConfig } from "cf/config";

export default defineConfig({
	// The cynco.io account, which owns the claudekl.com zone.
	accountId: "9c006d850453ab5c068f5688d138521b",
	worker: {
		name: "claudekl",
		compatibilityDate: "2026-11-03",
		compatibilityFlags: [
			"nodejs_compat",
		],
		entrypoint: "@tanstack/react-start/server-entry",
		observability: {
			enabled: true,
		},
		domains: [
			"claudekl.com",
			"www.claudekl.com",
		],
		// The ideas board. Secrets are uploaded with `cf deploy --secrets-file .secrets.env`;
		// local values live in .dev.vars.
		env: {
			EMAIL_FROM: bindings.text("ideas@claudekl.com"),
			ADMINS: bindings.secret(),
			GITHUB_CLIENT_ID: bindings.secret(),
			GITHUB_CLIENT_SECRET: bindings.secret(),
			TURNSTILE_SITE_KEY: bindings.secret(),
			TURNSTILE_SECRET: bindings.secret(),
			DB: bindings.d1({
				name: "claudekl-ideas",
				id: "0c752f00-f881-44a0-8bc1-6766c643196a",
			}),
			EMAIL: bindings.sendEmail({}),
		},
	},
});

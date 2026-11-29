// Claude's documented install link: it opens Customize → Connectors with the
// add-custom-connector dialog filled in, and the person confirms. Signed-out
// visitors sign in first. Works on Free (one custom connector) and paid plans.
// https://claude.com/docs/connectors/building/directory-vs-custom
export function claudeConnectorUrl(endpoint: string) {
  return (
    "https://claude.ai/customize/connectors?modal=add-custom-connector&connectorName=" +
    encodeURIComponent("Founder Prism") +
    "&connectorUrl=" +
    encodeURIComponent(endpoint)
  );
}

import { DomainFinderApp } from "@/components/DomainFinderApp";
import { getServerConfig } from "@/lib/server-config";

export default function HomePage() {
  const config = getServerConfig();

  return (
    <DomainFinderApp
      config={{
        appName: config.appName,
        supportedTlds: config.supportedTlds,
        defaultTlds: config.defaultTlds,
        purchaseUrlTemplate: config.purchaseUrlTemplate,
        maxCandidatesDefault: config.maxCandidatesDefault,
        aiSuggestionsEnabled: config.aiSuggestionsEnabled,
        isDevelopment: config.isDevelopment,
      }}
    />
  );
}

import { PolicyPage } from "@/components/static-pages";

export default async function Page({ params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  return <PolicyPage policyKey={key} />;
}

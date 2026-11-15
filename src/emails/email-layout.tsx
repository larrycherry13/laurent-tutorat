import { Body, Container, Head, Heading, Hr, Html, Preview, Section, Text } from "react-email";

const styles = {
  body: { backgroundColor: "#f5f5f4", fontFamily: "Helvetica, Arial, sans-serif", margin: 0, padding: "24px 0" },
  container: { backgroundColor: "#ffffff", borderRadius: "12px", margin: "0 auto", maxWidth: "560px", padding: "32px 24px" },
  heading: { color: "#1c1917", fontSize: "22px", lineHeight: "1.3", margin: "0 0 16px" },
  footer: { color: "#78716c", fontSize: "13px", lineHeight: "1.5", margin: 0 },
} as const;

export const emailText = { color: "#1c1917", fontSize: "16px", lineHeight: "1.6", margin: "0 0 12px" } as const;

export const emailBox = {
  backgroundColor: "#f5f5f4",
  borderRadius: "8px",
  margin: "16px 0",
  padding: "16px",
} as const;

export function EmailLayout({
  preview,
  title,
  children,
}: {
  preview: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <Html lang="fr-CA">
      <Head />
      <Preview>{preview}</Preview>
      <Body style={styles.body}>
        <Container style={styles.container}>
          <Heading as="h1" style={styles.heading}>
            {title}
          </Heading>
          <Section>{children}</Section>
          <Hr style={{ borderColor: "#e7e5e4", margin: "24px 0 16px" }} />
          <Text style={styles.footer}>Laurent Tutorat · Tutorat en mathématiques et en sciences à Québec</Text>
        </Container>
      </Body>
    </Html>
  );
}

/** « Libellé : valeur » line inside a summary box. */
export function EmailRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <Text style={{ ...emailText, margin: "0 0 6px" }}>
      <strong>{label} :</strong> {children}
    </Text>
  );
}

interface WelcomeTemplateProps {
  name: string;
  companyName: string;
  loginUrl: string;
  verificationUrl: string;
  setPasswordUrl?: string;
}

export function welcomeTemplate({
  name,
  companyName,
  loginUrl,
  verificationUrl,
  setPasswordUrl,
}: WelcomeTemplateProps): string {
  return `
<p>
Olá, <strong>${name}</strong>.
</p>
<p>
  A sua conta foi criada com sucesso no SchedulerPro.
</p>

<p>
  Está associado à empresa
  <strong>${companyName}</strong>.
</p>

<p>
  Antes de aceder à plataforma, confirme o seu endereço de e-mail:
</p>

<div style="margin: 32px 0;">
  <a
    href="${verificationUrl}"
    style="
      display: inline-block;
      padding: 12px 24px;
      background-color: #16a34a;
      color: #ffffff;
      text-decoration: none;
      border-radius: 6px;
      font-weight: bold;
    "
  >
    Verificar e-mail
  </a>
</div>

<p
  style="
    font-size: 13px;
    line-height: 1.5;
    color: #6b7280;
  "
>
  Este link é utilizado para confirmar que este endereço de e-mail
  pertence a si.
</p>

${
  setPasswordUrl
    ? `
<p>
  Defina a sua palavra-passe através do link abaixo. Este link é de utilização única e tem prazo de validade.
</p>
<div style="margin: 32px 0;">
  <a
    href="${setPasswordUrl}"
    style="
      display: inline-block;
      padding: 12px 24px;
      background-color: #0f766e;
      color: #ffffff;
      text-decoration: none;
      border-radius: 6px;
      font-weight: bold;
    "
  >
    Definir palavra-passe
  </a>
</div>
`
    : ""
}

<p>
  Para aceder à plataforma, clique no botão abaixo:
</p>

<div style="margin: 32px 0;">
  <a
    href="${loginUrl}"
    style="
      display: inline-block;
      padding: 12px 24px;
      background-color: #2563eb;
      color: #ffffff;
      text-decoration: none;
      border-radius: 6px;
      font-weight: bold;
    "
  >
    Aceder ao SchedulerPro
  </a>
</div>

<p>
  Se não reconhece esta conta, pode ignorar este e-mail.
</p>

<hr
  style="
    margin: 32px 0;
    border: 0;
    border-top: 1px solid #e5e7eb;
  "
/>

<p
  style="
    margin: 0;
    font-size: 12px;
    color: #6b7280;
  "
>
  Este é um e-mail automático. Por favor, não responda.
</p>

<p
  style="
    margin-top: 8px;
    font-size: 12px;
    color: #6b7280;
  "
>
  SchedulerPro
</p>

`;
}

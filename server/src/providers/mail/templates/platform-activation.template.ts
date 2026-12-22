interface PlatformActivationTemplateProps {
  activationUrl: string;
  activationToken: string;
}

export function platformActivationTemplate({
  activationUrl,
  activationToken,
}: PlatformActivationTemplateProps): string {
  return `
<p>Foi criado o primeiro administrador global do SchedulerPro.</p>
<p>
  Para concluir a activação, configure o segundo factor de autenticação
  através do link abaixo. Este link é de utilização única e tem prazo de validade.
</p>
<p>
  <a href="${activationUrl}">Activar administrador global</a>
</p>
<p>
  Se o link não abrir, cole este token na página de activação:
</p>
<p>
  <code>${activationToken}</code>
</p>
<p>Este e-mail não contém palavra-passe nem segredo TOTP.</p>
`;
}

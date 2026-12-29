export const HttpMessages = {
  /*Operações*/
  SUCCESS: "Operação realizada com sucesso.",
  CREATED: "Registro criado com sucesso.",
  UPDATED: "Registro atualizado com sucesso.",
  DELETED: "Registro removido com sucesso.",
  NOT_FOUND: "Registro não encontrado.",
  VALIDATION_ERROR: "Erro de validação.",
  INTERNAL_ERROR: "Erro interno do servidor.",
  INVALID_TOKEN: "Token inválido.",
  INVALID_REFRESH_TOKEN: "Refresh Token inválido.",
  TOKEN_EXPIRED: "Token expirado.",
  INVALID_SESSION: "Sessão inválida.",
  SESSION_IDLE_TIMEOUT:
    "Sessão expirada por inatividade. Faça login novamente.",
  SESSION_ABSOLUTE_TIMEOUT:
    "Sessão expirada por tempo máximo de uso. Faça login novamente.",
  UNAUTHORIZED: "Não autenticado.",
  INVALID_CREDENTIALS: "Email ou senha inválidos.",
  PASSWORD_CHANGE_REQUIRED: "É necessário alterar a senha antes de prosseguir.",
  TIMEZONE_INVALID: "Timezone IANA inválido.",
  TIMEZONE_REQUIRED: "O timezone é obrigatório.",

  /*Usuario*/
  USER_DISABLED: "Usuário desativado.",
  USER_SUSPENDED_BY_COMPANY_DEACTIVATION:
    "A empresa está suspensa. O seu acesso operacional está temporariamente indisponível.",
  USER_NOT_UNAUTHORIZED: "Usuário não autorizado.",
  USER_NOT_PERMISSION: "Usuário não possui permissão para executar esta ação.",
  USER_NOT_PREVILEGES:
    "Usuário não possui privilégios para executar esta ação.",
  USER_BLOCKED: "Conta temporariamente bloqueada.",
  USER_CREATED: "Usuário criado com sucesso.",
  USER_FOUND: "Usuário encontrado.",
  USER_ACTIVATED: "Usuário ativado com sucesso.",
  USER_DEACTIVATED: "Usuário desativado com sucesso.",
  USER_UPDATED: "Usuário atualizado com sucesso.",
  USERS_FOUND: "Usuários encontrados.",
  USER_NOT_FOUND: "Usuário não encontrado.",
  USER_REMOVED: "Usuário removido com sucesso.",
  EMAIL_NOT_VERIFIED: "Confirme seu e-mail antes de acessar.",
  PASSWORD_VALID: "Senha válida.",
  PASSWORD_RESET_SUCCESS: "Senha redefinida com sucesso.",
  PASSWORD_RESET_FAILED: "Falha ao redefinir a senha.",
  LOGIN_UPDATED: "Último login atualizado.",
  LOGIN_FAILED: "Falha ao atualizar último login.",
  ACCOUNT_LOCKED:
    "Conta bloqueada devido a múltiplas tentativas de login falhadas.",
  PASSWORDS_DO_NOT_MATCH: "As senhas informadas não conferem.",
  EMAIL_ALREADY_EXISTS: "Já existe um usuário com este e-mail.",

  LOGOUT_SUCCESS: "Logout realizado com sucesso.",
  PLATFORM_MFA_REQUIRED: "É necessário configurar o MFA antes do acesso administrativo.",
  PLATFORM_MFA_INVALID: "Código MFA inválido.",
  PLATFORM_ACTIVATION_INVALID: "Token de activação inválido.",
  PLATFORM_INITIAL_ADMIN_REFUSED:
    "A criação inicial do administrador global foi recusada.",
  PLATFORM_ADMIN_DISABLED: "Administrador global desactivado.",
  PLATFORM_ACTIVATION_EMAIL_FAILED:
    "O administrador foi criado, mas o e-mail de activação não foi enviado. Execute npm run reissue:platform-activation.",
  PLATFORM_ACTIVATION_REISSUE_REFUSED:
    "A reemissão do token de activação foi recusada.",
  PLATFORM_ACTIVATION_REISSUE_EMAIL_FAILED:
    "O token de activação foi reemitido, mas o e-mail não foi enviado. Execute novamente npm run reissue:platform-activation.",
  PLATFORM_REGISTRATION_NOT_FOUND: "Registo não encontrado.",
  PLATFORM_REGISTRATION_DECISION_REFUSED:
    "A decisão sobre o registo foi recusada.",
  PLATFORM_TRIAL_EXTENSION_REFUSED: "A extensão do teste foi recusada.",
  PRICE_BOOK_FOUND: "Tabela de preços encontrada.",
  PRICE_BOOK_UPDATED: "Tabela de preços actualizada.",
  PRICE_BOOK_UNAVAILABLE:
    "Não existe preço activo para o país comercial da empresa.",
  PRICE_BOOK_INVALID: "A alteração da tabela de preços foi recusada.",
  SUBSCRIPTIONS_FOUND: "Assinaturas encontradas.",
  SUBSCRIPTION_FOUND: "Assinatura encontrada.",
  BILLING_FOUND: "Informação comercial encontrada.",
  PAYMENTS_FOUND: "Pagamentos encontrados.",
  PAYMENT_SUBMITTED: "Pagamento submetido.",
  PAYMENT_CONFIRMED: "Pagamento confirmado.",
  PAYMENT_REJECTED: "Pagamento rejeitado.",
  PAYMENT_NOT_FOUND: "Pagamento não encontrado.",
  PAYMENT_INVALID: "O pagamento não é válido.",
  PAYMENT_METHOD_INVALID: "O método de pagamento não é válido para o país da empresa.",
  PAYMENT_PENDING_EXISTS: "Já existe um pagamento submetido a aguardar decisão.",
  PAYMENT_IDEMPOTENCY_CONFLICT:
    "A chave de idempotência já foi usada com dados diferentes.",
  PAYMENT_CONFIRMATION_REFUSED: "A confirmação do pagamento foi recusada.",
  PAYMENT_REJECTION_REFUSED: "A rejeição do pagamento foi recusada.",
  FOUNDER_COUNTER_FOUND: "Vagas de fundador encontradas.",
  COMMERCIAL_DATA_MISSING:
    "A empresa não tem dados comerciais suficientes para esta operação.",
  CURRENCY_MISMATCH: "A moeda do pedido não corresponde à moeda comercial da empresa.",
  COUNTRY_INVALID: "O país deve ser PT ou BR.",
  REGISTER_PENDING_EMAIL:
    "Conta criada. Confirme o e-mail para continuar.",
  RESEND_VERIFICATION:
    "Se a conta existir e o e-mail ainda não estiver confirmado, será enviado um novo e-mail de confirmação.",

  INVALID_USER: "Usuário inválido.",
  PASSWORD_CHANGED: "Senha alterada com sucesso.",
  PASSWORD_CHANGE_FAILED: "Falha ao alterar a senha.",
  PASSWORD_RESET_TOKEN_INVALID: "Token de redefinição de senha inválido.",
  PASSWORD_RESET_TOKEN_EXPIRED: "Token de redefinição de senha expirado.",
  EMAIL_SEND_FAILED: "Falha ao enviar o e-mail. Tente novamente mais tarde.",

  /*Empresa*/
  COMPANY_FOUND: "Empresa encontrada.",
  COMPANIES_FOUND: "Empresas encontradas.",
  COMPANY_NOT_FOUND: "Empresa não encontrada.",
  COMPANY_CREATED: "Empresa criada com sucesso.",
  COMPANY_UPDATED: "Empresa atualizada com sucesso.",
  COMPANY_REMOVED: "Empresa removida com sucesso.",
  COMPANY_DELETE_BLOCKED_OPEN_APPOINTMENTS:
    "Não é possível eliminar a empresa enquanto existirem agendamentos futuros ou em curso. Conclua ou cancele esses agendamentos antes de continuar.",
  COMPANY_ACTIVATED: "Empresa ativada com sucesso.",
  COMPANY_DEACTIVATED: "Empresa desativada com sucesso.",
  COMPANY_ALREADY_EXISTS: "Já existe uma empresa com este nome.",
  COMPANY_INVALID: "Empresa inválida.",
  COMPANY_INACTIVE: "A empresa não está ativa para receber agendamentos.",
  COMPANY_INACTIVE_OPERATION:
    "A empresa está desactivada. Esta operação não está disponível.",
  COMPANY_INACTIVE_ACCESS:
    "A empresa está desactivada. O acesso ao sistema não está disponível.",
  COMPANY_ACCESS_DENIED:
    "A empresa não está autorizada para esta operação.",
  ADMIN_SUSPENSION_CREATED: "Suspensão administrativa registada.",
  ADMIN_SUSPENSION_LIFTED: "Suspensão administrativa levantada.",
  ADMIN_SUSPENSION_EXISTS: "Já existe uma suspensão administrativa activa.",
  ADMIN_SUSPENSION_NOT_FOUND: "Não existe suspensão administrativa activa.",
  ADMIN_SUSPENSION_INVALID: "A suspensão administrativa é inválida.",
  FINANCIAL_EXCEPTION_CREATED: "Excepção financeira registada.",
  FINANCIAL_EXCEPTION_INVALID: "A excepção financeira é inválida.",
  FINANCIAL_EXCEPTION_EXISTS: "Já existe uma excepção financeira válida.",
  FINANCIAL_EXCEPTION_CANCEL_LIMIT:
    "A excepção financeira não pode ultrapassar o cancelamento agendado.",
  SUBSCRIPTION_CANCELLED: "Cancelamento comercial registado.",
  SUBSCRIPTION_CANCEL_EXISTS: "O cancelamento comercial já está registado.",
  SUBSCRIPTION_CANCEL_INCONSISTENT:
    "Os períodos pagos não coincidem com a assinatura. O cancelamento não foi aplicado.",
  SUBSCRIPTION_NOT_CANCELLABLE:
    "Não existe uma contratação vigente para cancelar.",
  PAYMENT_CANCEL_LIMIT:
    "O pagamento não pode prolongar a contratação para além do cancelamento agendado.",
  REENTRY_REQUESTED: "Pedido de reentrada registado.",
  REENTRY_REQUESTS_FOUND: "Pedidos de reentrada encontrados.",
  REENTRY_DECIDED: "Pedido de reentrada decidido.",
  REENTRY_NOT_AVAILABLE:
    "A reentrada só está disponível depois do cancelamento efectivo.",
  REENTRY_PENDING_EXISTS: "Já existe um pedido de reentrada pendente.",
  REENTRY_DECISION_REFUSED: "A decisão de reentrada não pode ser aplicada.",
  REENTRY_INVALID: "O pedido de reentrada é inválido.",
  COMPANY_ACCESS_FOUND: "Estado de autorização encontrado.",
  ADMIN_SUSPENSIONS_FOUND: "Suspensões administrativas encontradas.",
  FINANCIAL_EXCEPTIONS_FOUND: "Excepções financeiras encontradas.",
  COMPANY_FIRST_ACTIVATION_REQUIRED:
    "A primeira activação ocorre automaticamente no início do período experimental.",
  COMPANY_OPERATION_REQUEST_REQUIRED:
    "A alteração operacional da empresa passa a ser feita por pedido ao administrador global.",
  OPERATION_REQUEST_CREATED: "Pedido operacional registado.",
  OPERATION_REQUESTS_FOUND: "Pedidos operacionais encontrados.",
  OPERATION_REQUEST_DECIDED: "Pedido operacional decidido.",
  OPERATION_REQUEST_PENDING_EXISTS:
    "Já existe um pedido pendente deste tipo para a empresa.",
  OPERATION_REQUEST_INVALID:
    "O pedido operacional não é válido para o estado actual da empresa.",
  OPERATION_REQUEST_NOT_FOUND: "Pedido operacional não encontrado.",
  OPERATION_REQUEST_DECISION_REFUSED:
    "A decisão deste pedido operacional foi recusada.",
  OPERATION_REQUEST_STALE:
    "O pedido operacional já não é compatível com o estado actual da empresa.",
  OPERATION_REQUEST_STATUS_INVALID:
    "O estado do pedido deve ser pending, approved ou rejected.",
  COMPANY_LOGO_UPDATED: "Logo da empresa atualizada com sucesso.",
  COMPANY_LOGO_REMOVED: "Logo da empresa removida com sucesso.",

  /*Serviço*/
  SERVICE_FOUND: "Serviço encontrado.",
  SERVICES_FOUND: "Serviços encontrados.",
  SERVICE_NOT_FOUND: "Serviço não encontrado.",
  SERVICE_CREATED: "Serviço criado com sucesso.",
  SERVICE_UPDATED: "Serviço atualizado com sucesso.",
  SERVICE_REMOVED: "Serviço removido com sucesso.",
  SERVICE_ACTIVATED: "Serviço ativado com sucesso.",
  SERVICE_DEACTIVATED: "Serviço desativado com sucesso.",

  /**
   * Serviço que existe e pertence à empresa, mas está inativo.
   *
   * Diferente de `SERVICE_NOT_FOUND` de propósito: empresa errada ou
   * serviço eliminado devolvem 404, serviço inativo devolve 400.
   */
  SERVICE_INACTIVE: "Serviço encontra-se inativo.",

  /*Clientes*/
  CLIENT_CREATED: "Cliente criado com sucesso.",
  CLIENT_UPDATED: "Cliente atualizado com sucesso.",
  CLIENT_DELETED: "Cliente removido com sucesso.",
  CLIENT_FOUND: "Cliente encontrado.",
  CLIENTS_FOUND: "Clientes encontrados.",
  CLIENT_ACTIVATED: "Cliente ativado com sucesso.",
  CLIENT_DEACTIVATED: "Cliente desativado com sucesso.",
  CLIENT_NOT_FOUND: "Cliente não encontrado.",
  CLIENT_EMAIL_REQUIRED:
    "O cliente precisa de um e-mail para receber o convite de acesso.",
  CLIENT_PROFILE_FOUND: "Perfil do cliente encontrado.",
  CLIENT_LINK_REQUIRED:
    "Esta conta de acesso ao portal não está vinculada a um cliente.",
  CLIENT_ROLE_FORBIDDEN:
    "O acesso de um cliente ao portal deve ser criado pelo fluxo de convites.",
  CLIENT_ACCESS_DENIED: "Não tem permissão para aceder a este cliente.",
  CLIENT_PHOTO_UPDATED: "Foto do cliente atualizada com sucesso.",
  CLIENT_PHOTO_REMOVED: "Foto do cliente removida com sucesso.",
  MY_APPOINTMENTS_FOUND: "Meus agendamentos encontrados.",

  /*Convite de conta CLIENT (Stage 32)*/
  CLIENT_INVITE_SENT: "Convite enviado para o e-mail do cliente.",
  CLIENT_INVITE_FOUND: "Convite válido.",
  CLIENT_INVITE_INVALID: "Este convite não é mais válido.",
  CLIENT_INVITE_EXPIRED:
    "Este convite expirou. Solicite um novo convite ao responsável.",
  CLIENT_ALREADY_HAS_ACCOUNT: "Este cliente já possui uma conta de acesso.",
  CLIENT_EMAIL_INVALID: "O e-mail do cliente não é válido.",
  CLIENT_ACCOUNT_CREATED:
    "Conta criada com sucesso. Já pode iniciar sessão.",

  /*Agendamentos*/
  APPOINTMENT_CREATED: "Agendamento criado com sucesso.",
  APPOINTMENT_UPDATED: "Agendamento atualizado com sucesso.",
  APPOINTMENT_DELETED: "Agendamento removido com sucesso.",
  APPOINTMENT_FOUND: "Agendamento encontrado.",
  APPOINTMENTS_FOUND: "Agendamentos encontrados.",
  APPOINTMENT_NOT_FOUND: "Agendamento não encontrado.",
  EMPLOYEE_CONFLICT: "O funcionário já possui um agendamento neste horário.",
  EMPLOYEE_INACTIVE: "Funcionário encontra-se inativo.",
  CLIENT_CONFLICT: "O cliente já possui um agendamento neste horário.",
  APPOINTMENT_NO_SHOW: "Agendamento marcado como não comparecimento.",
  APPOINTMENT_CANCELLED: "Agendamento cancelado com sucesso.",
  APPOINTMENT_COMPLETED: "Agendamento concluído com sucesso.",
  APPOINTMENT_CONFIRMED: "Agendamento confirmado com sucesso.",
  STATUS_TRANSITION_NOT_ALLOWED:
    "Não é possível alterar o status deste agendamento.",
  STATUS_UPDATE_FAILED: "Não foi possível atualizar o status do agendamento.",
  APPOINTMENT_START_IN_PAST: "Não é possível agendar em um horário que já passou.",
  APPOINTMENT_CONFIRM_START_PASSED:
    "O horário deste agendamento já foi ultrapassado. Não é possível confirmá-lo. Aguarda o processamento automático.",
  APPOINTMENT_UPDATE_FIELD_NOT_ALLOWED:
    "Este perfil não pode alterar cliente, serviço ou funcionário do agendamento.",

  /*Agendamento público (sem autenticação)*/
  TOO_MANY_REQUESTS:
    "Demasiadas tentativas de agendamento. Tente novamente mais tarde.",

  /**
   * Mensagem ÚNICA para qualquer falha de token público.
   *
   * Token malformado, token inexistente e agendamento eliminado
   * soft devolvem exatamente esta mensagem, para que a rota
   * não confirme a existência de um agendamento a quem está a
   * tentar adivinhar tokens.
   */
  PUBLIC_APPOINTMENT_NOT_FOUND: "Agendamento não encontrado.",

  /**
   * Agendamento que já não pode ser alterado nem cancelado pelo
   * link público: cancelado, concluído, no-show, ou já iniciado.
   */
  PUBLIC_APPOINTMENT_NOT_EDITABLE:
    "Este agendamento já não pode ser alterado nem cancelado.",

  /**
   * ==========================================================
   * Respostas do catálogo público (Stage 31 Parte 4).
   *
   * São mensagens de sucesso de leitura, como as de qualquer
   * outro `*_FOUND` do projeto. As regras de elegibilidade
   * (empresa/serviço/profissional inativos) reutilizam as
   * mensagens acima, para que a criação pública e a consulta de
   * catálogo nunca falem de maneiras diferentes.
   * ==========================================================
   */
  PUBLIC_SERVICES_FOUND: "Serviços disponíveis encontrados.",
  PUBLIC_EMPLOYEES_FOUND: "Profissionais disponíveis encontrados.",
  PUBLIC_AVAILABILITY_FOUND: "Horários disponíveis encontrados.",

  /*Disponibilidade de funcionários*/
  AVAILABILITY_CREATED: "Disponibilidade do funcionário criada com sucesso.",
  AVAILABILITY_UPDATED:
    "Disponibilidade do funcionário atualizada com sucesso.",
  AVAILABILITY_DELETED: "Disponibilidade do funcionário removida com sucesso.",
  AVAILABILITY_FOUND: "Disponibilidade do funcionário encontrada.",
  AVAILABILITIES_FOUND: "Disponibilidades do funcionário encontradas.",
  AVAILABILITY_NOT_FOUND: "Disponibilidade do funcionário não encontrada.",

  /*Exceções de disponibilidade (bloqueios/férias/feriados)*/
  AVAILABILITY_EXCEPTION_CREATED:
    "Exceção de disponibilidade criada com sucesso.",
  AVAILABILITY_EXCEPTION_UPDATED:
    "Exceção de disponibilidade atualizada com sucesso.",
  AVAILABILITY_EXCEPTION_DELETED:
    "Exceção de disponibilidade removida com sucesso.",
  AVAILABILITY_EXCEPTION_FOUND: "Exceção de disponibilidade encontrada.",
  AVAILABILITY_EXCEPTIONS_FOUND:
    "Exceções de disponibilidade encontradas.",
  AVAILABILITY_EXCEPTION_NOT_FOUND:
    "Exceção de disponibilidade não encontrada.",
  EXCEPTION_APPOINTMENT_CONFLICT:
    "Não é possível aplicar esta exceção porque existe um agendamento ativo nesse período.",

  EMPLOYEE_NOT_AVAILABLE: "O funcionário não está disponível neste horário.",

  /*Relatórios*/
  REPORT_OVERVIEW_FOUND: "Visão geral de agendamentos gerada com sucesso.",
  REPORT_REVENUE_FOUND: "Receita estimada calculada com sucesso.",
  REPORT_TOP_SERVICES_FOUND: "Ranking de serviços gerado com sucesso.",
  REPORT_EMPLOYEES_FOUND: "Ranking de funcionários gerado com sucesso.",
  REPORT_CLIENTS_FOUND: "Clientes recorrentes gerados com sucesso.",
  REPORT_CANCELLATIONS_FOUND: "Relatório de cancelamentos gerado com sucesso.",

  DASHBOARD_SUMMARY_FOUND: "Resumo do dashboard gerado com sucesso.",

  /*Notificações*/
  NOTIFICATIONS_FOUND: "Notificações encontradas.",
  NOTIFICATION_NOT_FOUND: "Notificação não encontrada.",
  NOTIFICATION_READ: "Notificação marcada como lida.",
  NOTIFICATIONS_READ: "Todas as notificações foram marcadas como lidas.",
  NOTIFICATION_UNREAD_COUNT_FOUND:
    "Quantidade de notificações não lidas obtida com sucesso.",

  /*Imagens*/
  IMAGE_UPLOADED: "Imagem enviada com sucesso.",
  IMAGE_UPDATED: "Imagem atualizada com sucesso.",
  IMAGE_REMOVED: "Imagem removida com sucesso.",
  EMPLOYEE_PHOTO_UPDATED: "Foto do funcionário atualizada com sucesso.",
  EMPLOYEE_PHOTO_REMOVED: "Foto do funcionário removida com sucesso.",
  USER_NOT_EMPLOYEE:
    "A operação só está disponível para o perfil de funcionário.",
  IMAGE_FILE_REQUIRED: "É necessário enviar um ficheiro de imagem.",
  IMAGE_FILE_EMPTY: "O ficheiro de imagem enviado está vazio.",
  IMAGE_FILE_TOO_LARGE: "A imagem excede o tamanho máximo de 5 MB.",
  IMAGE_FORMAT_NOT_ALLOWED: "Formato de imagem não permitido.",
  IMAGE_FORMAT_ACCEPTED: "Formatos aceites",
  IMAGE_UPLOAD_FAILED:
    "Falha ao enviar a imagem. Tente novamente mais tarde.",
  IMAGE_REMOVE_FAILED:
    "Falha ao remover a imagem. Tente novamente mais tarde.",
  IMAGE_NOT_CONFIGURED:
    "O armazenamento de imagens não está configurado neste ambiente.",
} as const;

/**
 * Testes contra a TCL real. Executados somente com TV_HOST definido:
 *   $env:TV_HOST="192.168.0.50"; npm run test:integration
 *
 * Os casos são implementados nas Etapas 6 e 7. Um protocolo só é considerado
 * funcional depois de passar aqui, nunca apenas pelos testes com mocks.
 */
const TV_HOST = process.env.TV_HOST;
const describeReal = TV_HOST ? describe : describe.skip;

describeReal(`Android TV Remote v2 em ${TV_HOST ?? '(TV_HOST não definido)'}`, () => {
  it.todo('conecta na porta 6467 e inicia pareamento (código aparece na TV)');
  it.todo('valida o código e fixa o certificado da TV');
  it.todo('conecta na porta 6466 e recebe fabricante/modelo/recursos');
  it.todo('envia cada tecla da tabela de comandos e registra o resultado');
  it.todo('detecta desconexão quando a TV para de responder ao ping');
  it.todo('recusa conexão quando o certificado da TV não corresponde ao fixado');
});

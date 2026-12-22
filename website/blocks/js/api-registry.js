// =============================================================================
// api-registry.js — Registro Central e Desacoplado da API Oficial do Discord
//                   e da biblioteca BosonsHiggs/brazbot.py.
//
// Para atualizar a versão da API do Discord no futuro (ex.: v10 -> v11,
// Voice Gateway v8 -> v9 ou novos endpoints REST/Intents), basta alterar
// este arquivo ou usar a aba "API Discord (Atualizável)" no Editor.
// =============================================================================

export const DISCORD_API_REGISTRY = {
  meta: {
    libraryName: 'brazbot.py',
    libraryRepo: 'https://github.com/BosonsHiggs/brazbot.py/',
    libraryVersion: '2.0.0',
    discordRestVersion: 'v10',
    discordVoiceVersion: 'v8',
    restBaseUrl: 'https://discord.com/api/v10',
    gatewayUrl: 'wss://gateway.discord.gg/?v=10&encoding=json',
    voiceGatewayUrl: 'wss://gateway.discord.gg/?v=8',
    userAgent: 'DiscordBot (https://github.com/BosonsHiggs/brazbot.py, 2.0.0)',
    voiceEncryptionModes: [
 'aead_aes256_gcm_rtpsize',
 'aead_xchacha20_poly1305_rtpsize'
    ],
    componentsV2Flag: 'IS_COMPONENTS_V2 = 1 << 15'
  },
  intents: {
    GUILDS: '1 << 0',
    GUILD_MEMBERS: '1 << 1',
    GUILD_MODERATION: '1 << 2',
    GUILD_VOICE_STATES: '1 << 7',
    GUILD_MESSAGES: '1 << 9',
    MESSAGE_CONTENT: '1 << 15',
    AUTO_MODERATION_CONFIGURATION: '1 << 20'
  },
  endpoints: {
    sendMessage: 'POST /channels/{channel_id}/messages',
    bulkDelete: 'POST /channels/{channel_id}/messages/bulk-delete',
    bulkBan: 'POST /guilds/{guild_id}/bulk-ban',
    interactionCallback: 'POST /interactions/{interaction_id}/{token}/callback',
    createAutoModRule: 'POST /guilds/{guild_id}/auto-moderation/rules',
    createThread: 'POST /channels/{channel_id}/threads'
  },
  customBlocks: []
};

export function atualizarVersaoApi({ restVersion, voiceVersion, libVersion, baseUrl }) {
  const m = DISCORD_API_REGISTRY.meta;
  if (restVersion) m.discordRestVersion = restVersion;
  if (voiceVersion) m.discordVoiceVersion = voiceVersion;
  if (libVersion) m.libraryVersion = libVersion;
  m.restBaseUrl = baseUrl || `https://discord.com/api/${m.discordRestVersion}`;
  const numRest = m.discordRestVersion.replace(/^v/i, '');
  const numVoice = m.discordVoiceVersion.replace(/^v/i, '');
  m.gatewayUrl = `wss://gateway.discord.gg/?v=${numRest}&encoding=json`;
  m.voiceGatewayUrl = `wss://gateway.discord.gg/?v=${numVoice}`;
  m.userAgent = `DiscordBot (${m.libraryRepo}, ${m.libraryVersion})`;
  return DISCORD_API_REGISTRY;
}

if (typeof window !== 'undefined') {
  window.DISCORD_API_REGISTRY = DISCORD_API_REGISTRY;
}

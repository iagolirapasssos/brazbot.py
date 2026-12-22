// =============================================================================
// exemplos-dados.js — 5 Cogs e Exemplos Oficiais do Blocord:
//   - Intents seletivas em cada exemplo (comentando todas as Intents não usadas)
//   - Proteção contra Muitas Conexões Simultâneas, Rate Limit (429) e Cooldown
//   - Player de Música WebAudio 48kHz funcional no navegador + Voice v8 AEAD
// =============================================================================

export const SCRIPTS_INICIAIS_MAIN = {
  blocks: {
    languageVersion: 0,
    blocks: [
      {
        type: 'evt_bandeira',
        id: 'hat_ready_1',
        x: 28,
        y: 24,
        next: {
          block: {
            type: 'rst_config_intents',
            id: 'blk_intents_main',
            fields: { PERFIL: 'mensagens', COMENTAR: 'sim' },
            next: {
              block: {
                type: 'rl_config_fila',
                id: 'blk_rl_main',
                inputs: {
                  REQS: { shadow: { type: 'math_number', fields: { NUM: 40 } } },
                  CONC: { shadow: { type: 'math_number', fields: { NUM: 3 } } }
                },
                next: {
                  block: {
                    type: 'evt_limpar_slash_antigos',
                    id: 'blk_clear_slash_1',
                    fields: { ESCOPO: 'ambos' },
                    inputs: { GUILD_ID: { block: { type: 'sen_servidor_id' } } },
                    next: {
                      block: {
                        type: 'evt_sincronizar_slash_local',
                        id: 'blk_sync_local_1',
                        fields: { LIMPAR: 'ambos' },
                        inputs: { GUILD_ID: { block: { type: 'sen_servidor_id' } } },
                        next: {
                          block: {
                            type: 'mov_presenca',
                            id: 'blk_pres_1',
                            fields: { TIPO: 'Jogando' },
                            inputs: { TEXTO: { shadow: { type: 'txt', fields: { TEXT: 'Blocord · Anti-RateLimit v10' } } } }
                          }
                        }
                      }
                    }
                  }
                }
              }
            }
          }
        }
      },
      {
        type: 'evt_comando_slash_escopo',
        id: 'hat_slash_info',
        x: 490,
        y: 24,
        fields: { CMD: 'info', DESC: 'Painel do bot no servidor com Cooldown', ESCOPO: 'local' },
        next: {
          block: {
            type: 'rl_cooldown_cmd',
            fields: { ESCOPO: 'user' },
            inputs: {
              SEG: { shadow: { type: 'math_number', fields: { NUM: 5 } } },
              AVISO: { shadow: { type: 'txt', fields: { TEXT: 'Cooldown ativo! Aguarde alguns segundos.' } } }
            },
            next: {
              block: {
                type: 'apa_embed',
                fields: { COR: '#5865F2' },
                inputs: {
                  TITULO: { shadow: { type: 'txt', fields: { TEXT: 'Slash Local + Anti-RateLimit' } } },
                  DESC: {
                    block: {
                      type: 'op_juntar',
                      inputs: {
                        A: { shadow: { type: 'txt', fields: { TEXT: 'Slash ativos: ' } } },
                        B: { block: { type: 'sen_slash_registrados' } }
                      }
                    }
                  }
                },
                next: {
                  block: {
                    type: 'cmp_container_v2',
                    fields: { BTN_ID: 'btn_global' },
                    inputs: {
                      TEXTO: { shadow: { type: 'txt', fields: { TEXT: 'Testado no servidor! Publique globalmente:' } } },
                      BTN_TXT: { shadow: { type: 'txt', fields: { TEXT: 'Enviar Global ' } } }
                    }
                  }
                }
              }
            }
          }
        }
      },
      {
        type: 'evt_comando_slash_escopo',
        id: 'hat_slash_global_cmd',
        x: 28,
        y: 340,
        fields: { CMD: 'global', DESC: 'Envia os comandos Slash globalmente', ESCOPO: 'local' },
        next: {
          block: {
            type: 'rl_cooldown_cmd',
            fields: { ESCOPO: 'guild' },
            inputs: {
              SEG: { shadow: { type: 'math_number', fields: { NUM: 15 } } },
              AVISO: { shadow: { type: 'txt', fields: { TEXT: 'Sincronização global em resfriamento (15s).' } } }
            },
            next: {
              block: {
                type: 'evt_sincronizar_slash_global',
                fields: { LIMPAR_LOCAL: 'sim' },
                inputs: { GUILD_ID: { block: { type: 'sen_servidor_id' } } },
                next: {
                  block: {
                    type: 'apa_responder',
                    inputs: {
                      TEXTO: { shadow: { type: 'txt', fields: { TEXT: 'Slash publicados globalmente para todos os servidores!' } } }
                    }
                  }
                }
              }
            }
          }
        }
      },
      {
        type: 'evt_comando_prefixo',
        id: 'hat_ping_1',
        x: 490,
        y: 310,
        fields: { CMD: 'ping' },
        next: {
          block: {
            type: 'rl_cooldown_cmd',
            fields: { ESCOPO: 'user' },
            inputs: {
              SEG: { shadow: { type: 'math_number', fields: { NUM: 3 } } },
              AVISO: { shadow: { type: 'txt', fields: { TEXT: 'Aguarde 3s para usar !ping novamente.' } } }
            },
            next: {
              block: {
                type: 'apa_responder',
                id: 'blk_pong_1',
                inputs: {
                  TEXTO: {
                    block: {
                      type: 'op_juntar',
                      inputs: {
                        A: { shadow: { type: 'txt', fields: { TEXT: 'Pong! ' } } },
                        B: { block: { type: 'sen_latencia' } }
                      }
                    }
                  }
                }
              }
            }
          }
        }
      }
    ]
  },
  workspaceComments: [
    {
      text: 'INTENTS DESTE EXEMPLO (Bot Principal):\nAtivas: guilds=True, guild_messages=True, message_content=True (para !ping).\n# Comentadas (NÃO USADAS):\n# intents.guild_presences = False\n# intents.guild_members = False\n# intents.guild_voice_states = False\n# intents.direct_messages = False',
      x: 28,
      y: 540,
      width: 390,
      height: 120
    }
  ]
};

export const SCRIPTS_INICIAIS_MOD = {
  blocks: {
    languageVersion: 0,
    blocks: [
      {
        type: 'evt_mensagem',
        id: 'hat_mod_msg',
        x: 28,
        y: 24,
        next: {
          block: {
            type: 'rst_config_intents',
            fields: { PERFIL: 'moderacao', COMENTAR: 'sim' },
            next: {
              block: {
                type: 'mod_profanity',
                fields: { ACAO: 'apagar_avisar' },
                next: {
                  block: {
                    type: 'mod_antiflood',
                    inputs: {
                      MAX: { shadow: { type: 'math_number', fields: { NUM: 4 } } },
                      JANELA: { shadow: { type: 'math_number', fields: { NUM: 3 } } }
                    }
                  }
                }
              }
            }
          }
        }
      },
      {
        type: 'evt_comando_slash_escopo',
        id: 'hat_mod_purge',
        x: 460,
        y: 24,
        fields: { CMD: 'limpar', DESC: 'Apaga mensagens em lote no canal (Bulk Delete)', ESCOPO: 'local' },
        next: {
          block: {
            type: 'rl_cooldown_cmd',
            fields: { ESCOPO: 'channel' },
            inputs: {
              SEG: { shadow: { type: 'math_number', fields: { NUM: 6 } } },
              AVISO: { shadow: { type: 'txt', fields: { TEXT: 'Aguarde 6s entre limpezas em lote para evitar Rate Limit.' } } }
            },
            next: {
              block: {
                type: 'mod_purge',
                inputs: { QTD: { shadow: { type: 'math_number', fields: { NUM: 20 } } } },
                next: {
                  block: {
                    type: 'apa_responder',
                    inputs: { TEXTO: { shadow: { type: 'txt', fields: { TEXT: '20 mensagens apagadas em lote (1 única requisição REST)!' } } } }
                  }
                }
              }
            }
          }
        }
      }
    ]
  },
  workspaceComments: [
    {
      text: 'INTENTS DESTE EXEMPLO (ModerationCog):\nAtivas: guilds=True, guild_moderation=True, guild_messages=True, message_content=True.\n# Comentadas (NÃO USADAS):\n# intents.guild_presences = False\n# intents.guild_voice_states = False\n# intents.guild_webhooks = False',
      x: 28,
      y: 260,
      width: 390,
      height: 110
    }
  ]
};

export const SCRIPTS_INICIAIS_MUSIC = {
  blocks: {
    languageVersion: 0,
    blocks: [
      {
        type: 'evt_comando_slash_escopo',
        id: 'hat_mus_entrar_slash',
        x: 28,
        y: 24,
        fields: { CMD: 'entrar', DESC: 'Faz o bot entrar no canal de voz do servidor (Voice v8)', ESCOPO: 'local' },
        next: {
          block: {
            type: 'rst_config_intents',
            fields: { PERFIL: 'musica', COMENTAR: 'sim' },
            next: {
              block: {
                type: 'voz8_conectar_aead',
                fields: { MODO: 'aead_aes256_gcm_rtpsize' },
                inputs: { CANAL: { shadow: { type: 'txt', fields: { TEXT: 'auto' } } } },
                next: {
                  block: {
                    type: 'voz8_udp_discovery',
                    next: {
                      block: {
                        type: 'apa_responder',
                        inputs: {
                          TEXTO: {
                            shadow: {
                              type: 'txt',
                              fields: { TEXT: 'Entrei no canal de voz (Voice Gateway v8 · AEAD AES256-GCM)! Use /tocar para iniciar o som.' }
                            }
                          }
                        }
                      }
                    }
                  }
                }
              }
            }
          }
        }
      },
      {
        type: 'evt_comando_prefixo',
        id: 'hat_mus_entrar_pref',
        x: 490,
        y: 24,
        fields: { CMD: 'entrar' },
        next: {
          block: {
            type: 'mov_entrar_voz',
            inputs: { CANAL: { shadow: { type: 'txt', fields: { TEXT: 'auto' } } } },
            next: {
              block: {
                type: 'apa_responder',
                inputs: {
                  TEXTO: {
                    shadow: {
                      type: 'txt',
                      fields: { TEXT: 'Conectado ao canal de voz do servidor! Use /tocar ou !tocar.' }
                    }
                  }
                }
              }
            }
          }
        }
      },
      {
        type: 'evt_comando_slash_escopo',
        id: 'hat_mus_play',
        x: 28,
        y: 260,
        fields: { CMD: 'tocar', DESC: 'Entra no canal de voz e toca música 48kHz (Voice v8 AEAD)', ESCOPO: 'local' },
        next: {
          block: {
            type: 'rl_cooldown_cmd',
            fields: { ESCOPO: 'user' },
            inputs: {
              SEG: { shadow: { type: 'math_number', fields: { NUM: 4 } } },
              AVISO: { shadow: { type: 'txt', fields: { TEXT: 'Aguarde 4s antes de trocar de faixa.' } } }
            },
            next: {
              block: {
                type: 'voz8_conectar_aead',
                fields: { MODO: 'aead_aes256_gcm_rtpsize' },
                inputs: { CANAL: { shadow: { type: 'txt', fields: { TEXT: 'auto' } } } },
                next: {
                  block: {
                    type: 'voz8_tocar_sintetizador',
                    fields: { ESTILO: 'lofi' },
                    inputs: { BPM: { shadow: { type: 'math_number', fields: { NUM: 110 } } } },
                    next: {
                      block: {
                        type: 'voz8_efeito_dsp',
                        fields: { FILTRO: 'bassboost' },
                        next: {
                          block: {
                            type: 'som_tocar_ytdlp',
                            inputs: { BUSCA: { shadow: { type: 'txt', fields: { TEXT: 'Lo-Fi Chill Study Beats (Opus 48kHz)' } } } },
                            next: {
                              block: {
                                type: 'apa_embed',
                                fields: { COR: '#D65CD6' },
                                inputs: {
                                  TITULO: { shadow: { type: 'txt', fields: { TEXT: 'Conectado na Voz + Tocando (Voice v8 AEAD)' } } },
                                  DESC: {
                                    block: {
                                      type: 'op_juntar',
                                      inputs: {
                                        A: { shadow: { type: 'txt', fields: { TEXT: 'Faixa ativa: ' } } },
                                        B: { block: { type: 'som_musica_atual' } }
                                      }
                                    }
                                  }
                                }
                              }
                            }
                          }
                        }
                      }
                    }
                  }
                }
              }
            }
          }
        }
      },
      {
        type: 'evt_comando_slash_escopo',
        id: 'hat_mus_stop',
        x: 490,
        y: 230,
        fields: { CMD: 'sair', DESC: 'Para a música e desconecta o bot do canal de voz', ESCOPO: 'local' },
        next: {
          block: {
            type: 'som_parar',
            next: {
              block: {
                type: 'mov_sair_voz',
                next: {
                  block: {
                    type: 'apa_responder',
                    inputs: { TEXTO: { shadow: { type: 'txt', fields: { TEXT: 'Saí do canal de voz e encerrei a música.' } } } }
                  }
                }
              }
            }
          }
        }
      }
    ]
  },
  workspaceComments: [
    {
      text: 'INTENTS DESTE EXEMPLO (MusicCog):\nAtivas: guilds=True, guild_voice_states=True (obrigatória p/ Opcode 4 Voice State Update).\nCom "auto" no bloco de voz, o bot detecta automaticamente o canal de voz em que você está (ou o 1º canal de voz do servidor)!\n# Comentadas (NÃO USADAS):\n# intents.guild_presences = False\n# intents.guild_members = False',
      x: 490,
      y: 430,
      width: 400,
      height: 120
    }
  ]
};

export const SCRIPTS_INICIAIS_SLASH = {
  blocks: {
    languageVersion: 0,
    blocks: [
      {
        type: 'evt_comando_slash_escopo',
        id: 'hat_limpar_slash_cmd',
        x: 28,
        y: 24,
        fields: { CMD: 'limpar_slash', DESC: 'Apaga comandos Slash antigos na Discord', ESCOPO: 'local' },
        next: {
          block: {
            type: 'rst_config_intents',
            fields: { PERFIL: 'slash_only', COMENTAR: 'sim' },
            next: {
              block: {
                type: 'rl_cooldown_cmd',
                fields: { ESCOPO: 'guild' },
                inputs: {
                  SEG: { shadow: { type: 'math_number', fields: { NUM: 10 } } },
                  AVISO: { shadow: { type: 'txt', fields: { TEXT: 'Aguarde 10s entre limpezas de Application Commands.' } } }
                },
                next: {
                  block: {
                    type: 'evt_limpar_slash_antigos',
                    fields: { ESCOPO: 'ambos' },
                    inputs: { GUILD_ID: { block: { type: 'sen_servidor_id' } } },
                    next: {
                      block: {
                        type: 'apa_responder',
                        inputs: { TEXTO: { shadow: { type: 'txt', fields: { TEXT: 'Todos os comandos Slash antigos foram limpos na Discord!' } } } }
                      }
                    }
                  }
                }
              }
            }
          }
        }
      }
    ]
  },
  workspaceComments: [
    {
      text: 'INTENTS DESTE EXEMPLO (SlashLocalGlobal):\nAtivas: NENHUMA intent privilegiada! Apenas Intents.none() / guilds=True.\n# Comentadas (TODAS as outras 15 Intents não são usadas p/ Slash puro):\n# intents.message_content = False\n# intents.guild_members = False\n# intents.guild_presences = False',
      x: 28,
      y: 250,
      width: 400,
      height: 115
    }
  ]
};

export const SCRIPTS_INICIAIS_RATELIMIT = {
  blocks: {
    languageVersion: 0,
    blocks: [
      {
        type: 'evt_comando_slash_escopo',
        id: 'hat_rl_alta_carga',
        x: 28,
        y: 24,
        fields: { CMD: 'processar_fila', DESC: 'Suporta muitas conexões simultâneas sem erro 429', ESCOPO: 'local' },
        next: {
          block: {
            type: 'rst_config_intents',
            fields: { PERFIL: 'slash_only', COMENTAR: 'sim' },
            next: {
              block: {
                type: 'rl_cooldown_cmd',
                fields: { ESCOPO: 'user' },
                inputs: {
                  SEG: { shadow: { type: 'math_number', fields: { NUM: 5 } } },
                  AVISO: { shadow: { type: 'txt', fields: { TEXT: 'Calma! Você está em cooldown de 5s para evitar Rate Limit.' } } }
                },
                next: {
                  block: {
                    type: 'rl_semaforo',
                    inputs: { MAX_CONC: { shadow: { type: 'math_number', fields: { NUM: 3 } } } },
                    next: {
                      block: {
                        type: 'ctl_defer',
                        next: {
                          block: {
                            type: 'rl_retry_429',
                            inputs: {
                              JITTER: { shadow: { type: 'math_number', fields: { NUM: 250 } } },
                              TENTATIVAS: { shadow: { type: 'math_number', fields: { NUM: 3 } } }
                            },
                            next: {
                              block: {
                                type: 'cmp_followup',
                                fields: { EFEMERO: 'nao' },
                                inputs: {
                                  TEXTO: {
                                    block: {
                                      type: 'op_juntar',
                                      inputs: {
                                        A: { shadow: { type: 'txt', fields: { TEXT: 'Processado na fila segura! Bucket restante: ' } } },
                                        B: { block: { type: 'rl_bucket_restante' } }
                                      }
                                    }
                                  }
                                }
                              }
                            }
                          }
                        }
                      }
                    }
                  }
                }
              }
            }
          }
        }
      }
    ]
  },
  workspaceComments: [
    {
      text: 'ARQUITETURA ANTI-RATE LIMIT (Muitas Conexões Simultâneas):\n1. Cooldown de 5s por usuário barra cliques repetidos na memória.\n2. Semáforo limita a 3 execuções simultâneas na fila.\n3. Defer (Opcode 5) amplia o prazo da Discord de 3s para 15 minutos.\n4. Auto-Retry 429 respeita o cabeçalho Retry-After + 250ms de jitter.',
      x: 28,
      y: 310,
      width: 420,
      height: 120
    }
  ]
};

export function criarCogsIniciais() {
  return [
    { id: 'cog_main', nome: 'Bot Principal', icone: '', blocos: JSON.parse(JSON.stringify(SCRIPTS_INICIAIS_MAIN)) },
    { id: 'cog_mod', nome: 'ModerationCog', icone: '', blocos: JSON.parse(JSON.stringify(SCRIPTS_INICIAIS_MOD)) },
    { id: 'cog_music', nome: 'MusicCog', icone: '', blocos: JSON.parse(JSON.stringify(SCRIPTS_INICIAIS_MUSIC)) },
    { id: 'cog_slash', nome: 'SlashLocalGlobal', icone: '', blocos: JSON.parse(JSON.stringify(SCRIPTS_INICIAIS_SLASH)) },
    { id: 'cog_ratelimit', nome: 'AntiRateLimitCog', icone: '', blocos: JSON.parse(JSON.stringify(SCRIPTS_INICIAIS_RATELIMIT)) }
  ];
}

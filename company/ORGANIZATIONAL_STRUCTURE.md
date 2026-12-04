# Estrutura Organizacional

```
                              ┌──────────────────────┐
                              │   CEO (humano)       │
                              │   Autoridade máxima  │
                              └──────────┬───────────┘
                                         │
                              ┌──────────▼───────────┐
                              │ ATLAS                │
                              │ Chief of Staff / PM  │
                              │ Gestão e Produto     │
                              └──────────┬───────────┘
                     coordena (≠ aprova) │
   ┌──────────────┬──────────────┬───────┴──────┬──────────────┬──────────────┐
┌──▼─────────┐ ┌──▼─────────┐ ┌──▼─────────┐ ┌──▼─────────┐ ┌──▼─────────┐ ┌──▼─────────┐
│ IRIS       │ │ LYRA       │ │ ORION      │ │ SENTINEL   │ │ NOVA       │ │ HERMES     │
│ Product    │ │ Designer   │ │ Full Stack │ │ QA /       │ │ Marketing  │ │ Negócios   │
│ Designer   │ │ Gráfica    │ │ Tech Lead  │ │ Segurança  │ │            │ │            │
│ Design e Experiência      │ │ Engenharia │ │ Qualidade  │ │ Marketing  │ │ Negócios   │
└────────────┘ └────────────┘ └────────────┘ └────────────┘ └────────────┘ └────────────┘
```
                         ┌──────────────────────┐
                         │   CEO (humano)       │
                         │   Autoridade máxima  │
                         └──────────┬───────────┘
                                    │
                         ┌──────────▼───────────┐
                         │ ATLAS                │
                         │ Chief of Staff / PM  │
                         │ Gestão e Produto     │
                         └──┬─────────┬──────┬──┘
              coordena      │         │      │   (coordena ≠ aprova)
          ┌─────────────────┘         │      └──────────────────┐
┌─────────▼─────────┐   ┌─────────────▼──────┐   ┌──────────────▼──────┐
│ IRIS              │   │ ORION              │   │ SENTINEL            │
│ Sr Product Design │   │ Sr Full Stack/Lead │   │ Sr QA / Security    │
│ Design e Experiên.│   │ Engenharia         │   │ Qualidade e Segur.  │
└───────────────────┘   └────────────────────┘   └─────────────────────┘
```

| ID | Nome | Cargo | Departamento | Arquivo de agente | Cor |
|---|---|---|---|---|---|
| ceo | CEO | Fundador / CEO | Diretoria | — (humano) | âmbar #D9A85B |
| atlas | Atlas | Chief of Staff / Senior Product Manager | Gestão e Produto | `.claude/agents/atlas.md` | azul-violeta |
| iris | Iris | Senior Product Designer | Design e Experiência | `.claude/agents/iris.md` | rosa-violeta |
| orion | Orion | Senior Full Stack Developer / Tech Lead | Engenharia | `.claude/agents/orion.md` | azul-grafite |
| sentinel | Sentinel | Senior QA Engineer / Security Analyst | Qualidade e Segurança | `.claude/agents/sentinel.md` | verde-grafite |
| lyra | Lyra | Designer Gráfica | Design e Experiência | `.claude/agents/lyra.md` | amarelo #FACC15 |
| nova | Nova | Head de Marketing | Marketing | `.claude/agents/nova.md` | laranja #FB923C |
| hermes | Hermes | Head de Negócios | Negócios | `.claude/agents/hermes.md` | turquesa #2DD4BF |

## Linhas de autoridade
- Somente o CEO aprova tarefas, permissões, entregas e publicações.
- Atlas propõe e coordena; não aprova.
- Sentinel pode **reprovar tecnicamente**; não pode autorizar publicação.
- Orion implementa apenas o escopo aprovado.
- Nova e Hermes produzem rascunhos e análises; nunca publicam, enviam propostas ou assumem compromissos em nome da empresa.
- Lyra cria apenas arte original; Iris acessa o Figma somente com a ferramenta Figma na tarefa aprovada.
- Nenhum agente altera suas próprias permissões ou as de outro.

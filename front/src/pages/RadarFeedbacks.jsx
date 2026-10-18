import { useState, useEffect, useMemo, useRef } from "react";
import { useNavigate } from "react-router-dom";
import Navbar from "../components/Navbar";
import Sidebar from "../components/Sidebar";
import { radarFeedbackService, userService } from "../services/api";
import { useToast } from "../context/ToastContext";

const ROTULOS_CATEGORIA = {
  qualidade_preparo: "Qualidade e Preparo",
  higiene_seguranca_alimentar: "Higiene e Segurança Alimentar",
  atendimento: "Atendimento e Cordialidade",
  espera: "Tempo de Espera e Fila",
  entrega_embalagem: "Entrega e Embalagem",
  porcao: "Porção e Tamanho",
  preco_custo_beneficio: "Preço / Custo-benefício",
  ambiente_acessibilidade: "Ambiente e Conforto",
  cardapio: "Cardápio e Opções",
  outros: "Outros / Menções Gerais",
};

const ROTULOS_CURTOS_CATEGORIA = {
  qualidade_preparo: "Qualidade / Sabor",
  higiene_seguranca_alimentar: "Segurança Alimentar",
  atendimento: "Atendimento",
  espera: "Tempo de Fila",
  entrega_embalagem: "Entrega / Embalagem",
  porcao: "Porção",
  preco_custo_beneficio: "Custo-benefício",
  ambiente_acessibilidade: "Ambiente",
  cardapio: "Cardápio",
  outros: "Outros",
};

const ESTILO_PILL_CATEGORIA = {
  higiene_seguranca_alimentar: "bg-red-50 text-red-800 border-red-200",
  atendimento: "bg-amber-50 text-amber-900 border-amber-200",
  qualidade_preparo: "bg-blue-50 text-blue-900 border-blue-200",
  espera: "bg-orange-50 text-orange-900 border-orange-200",
  entrega_embalagem: "bg-purple-50 text-purple-900 border-purple-200",
  porcao: "bg-emerald-50 text-emerald-900 border-emerald-200",
  preco_custo_beneficio: "bg-yellow-50 text-yellow-900 border-yellow-200",
  ambiente_acessibilidade: "bg-slate-50 text-slate-800 border-slate-200",
  cardapio: "bg-orange-50/70 text-orange-950 border-orange-200",
  outros: "bg-gray-100 text-gray-800 border-gray-200",
};

const ROTULOS_MOTIVO = {
  suspeita_seguranca_alimentar: "Suspeita segurança alimentar",
  prioridade_alta: "Prioridade alta",
  avaliacao_ambigua: "Ambígua",
  evidencia_invalida: "Evidência fora do texto",
  baixa_confianca: "Baixa confiança",
  categoria_outros: "Categoria 'Outros'",
  falha_ia: "Falha da IA",
  resposta_invalida: "Schema inválido",
};

const ROTULOS_PRIORIDADE_LONGO = {
  alta: "Crítico / Urgente",
  media: "Prioridade Média",
  baixa: "Prioridade Baixa",
};

const COR_PRIORIDADE_TEXTO = {
  alta: "text-[#C13D33] font-bold",
  media: "text-amber-800 font-semibold",
  baixa: "text-black/60 font-medium",
};

const formatarPct = (valor) =>
  valor === null || valor === undefined ? "—" : `${(valor * 100).toFixed(1)}%`;

const formatarTempo = (ms) => {
  if (ms === null || ms === undefined) return "—";
  if (ms < 1000) return `${Math.round(ms)} ms`;
  return `${(ms / 1000).toFixed(1)}s`;
};

const categoriaEfetiva = (a) => a.revisao_categoria || a.ia_categoria || "outros";
const prioridadeEfetiva = (a) => a.revisao_prioridade || a.ia_prioridade || "baixa";
const marcarTempo = () => Date.now();

const IconeCategoria = ({ categoria }) => {
  switch (categoria) {
    case "higiene_seguranca_alimentar":
      return (
        <svg className="w-4 h-4 text-[#C13D33] shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z" />
        </svg>
      );
    case "atendimento":
      return (
        <svg className="w-4 h-4 text-amber-800 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 6a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4.501 20.118a7.5 7.5 0 0114.998 0A17.933 17.933 0 0112 21.75c-2.676 0-5.216-.584-7.499-1.632z" />
        </svg>
      );
    case "espera":
      return (
        <svg className="w-4 h-4 text-[#4A3C24] shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
      );
    default:
      return (
        <svg className="w-4 h-4 text-black/70 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 8.25v-1.5m0 1.5c-1.355 0-2.697.056-4.024.166C6.845 8.51 6 9.473 6 10.608v2.513m6-4.87c1.355 0 2.697.055 4.024.165C17.155 8.51 18 9.473 18 10.608v2.513m-3-4.87v-1.5m-6 1.5v-1.5m12 9.75l-1.5.75a3.354 3.354 0 01-3 0 3.354 3.354 0 00-3 0 3.354 3.354 0 01-3 0 3.354 3.354 0 00-3 0 3.354 3.354 0 01-3 0L3 16.5m15-3.38a48.474 48.474 0 00-6-.37c-2.032 0-4.034.125-6 .37m12 0c.39.049.777.102 1.163.16 1.07.16 1.837 1.094 1.837 2.175v5.17c0 .62-.504 1.124-1.125 1.124H4.125A1.125 1.125 0 013 20.625v-5.17c0-1.08.768-2.014 1.837-2.174A47.78 47.78 0 016 13.12M12.265 3.11a.375.375 0 11-.53 0L12 2.845l.265.265z" />
        </svg>
      );
  }
};

const RadarFeedbacks = () => {
  const navigate = useNavigate();
  const toast = useToast();

  const [perfil, setPerfil] = useState(null);
  const [config, setConfig] = useState(null);
  const [execucoes, setExecucoes] = useState([]);
  const [detalheExecucao, setDetalheExecucao] = useState(null);
  const [sessoesManuais, setSessoesManuais] = useState([]);
  const [loading, setLoading] = useState(true);
  const [executando, setExecutando] = useState(false);
  const [abaAtiva, setAbaAtiva] = useState("painel");
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [aprovandoId, setAprovandoId] = useState(null);
  const secaoTabelaRef = useRef(null);

  // Controles de nova execução
  const [fonte, setFonte] = useState("demo");
  const [modo, setModo] = useState("simulado");
  const [idRestauranteFonte, setIdRestauranteFonte] = useState("");
  const [textoManualLote, setTextoManualLote] = useState(
    "Panela de Barro (fictício) | Feijoada | 1 | Encontrei um fio de cabelo no meio da feijoada.\nCantinho Baiano (fictício) | Acarajé | 2 | O acarajé chegou frio e murcho."
  );

  // Filtros da tabela
  const [filtroCategoria, setFiltroCategoria] = useState("todas");
  const [filtroPrioridade, setFiltroPrioridade] = useState("todas");
  const [filtroRestaurante, setFiltroRestaurante] = useState("todos");
  const [filtroPrato, setFiltroPrato] = useState("todos");
  const [filtroStatus, setFiltroStatus] = useState("todos");
  const [buscaTexto, setBuscaTexto] = useState("");

  // Revisão humana (modal)
  const [analiseSelecionada, setAnaliseSelecionada] = useState(null);
  const [revCategoria, setRevCategoria] = useState("");
  const [revPrioridade, setRevPrioridade] = useState("");
  const [revSuspeita, setRevSuspeita] = useState(false);
  const [revComentario, setRevComentario] = useState("");
  const [salvandoRevisao, setSalvandoRevisao] = useState(false);
  const inicioRevisaoRef = useRef(null);

  // Classificação manual cronometrada (mesma amostra)
  const [demoItens, setDemoItens] = useState([]);
  const [tamanhoAmostraManual, setTamanhoAmostraManual] = useState(10);
  const [sessaoManualAtiva, setSessaoManualAtiva] = useState(false);
  const [indiceManual, setIndiceManual] = useState(0);
  const [manualCatAtual, setManualCatAtual] = useState("qualidade_preparo");
  const [manualPriAtual, setManualPriAtual] = useState("media");
  const [respostasManuais, setRespostasManuais] = useState([]);
  const inicioItemManualRef = useRef(null);
  const [salvandoSessaoManual, setSalvandoSessaoManual] = useState(false);

  useEffect(() => {
    const carregarInicial = async () => {
      try {
        const dadosPerfil = await userService.getPerfil();
        setPerfil(dadosPerfil);
        const tipo = (dadosPerfil.tipoUsuario || "").toLowerCase();
        if (tipo !== "dono" && tipo !== "admin") {
          setLoading(false);
          return;
        }

        const [cfg, listaExec, listaSessoes, demo] = await Promise.all([
          radarFeedbackService.obterConfiguracao(),
          radarFeedbackService.listarExecucoes(),
          radarFeedbackService.listarSessoesManuais(),
          radarFeedbackService.obterDemo(),
        ]);
        setConfig(cfg);
        setModo(cfg.modo_padrao || "simulado");
        setExecucoes(listaExec);
        setSessoesManuais(listaSessoes);
        setDemoItens(demo.avaliacoes || []);

        if (listaExec.length > 0) {
          const det = await radarFeedbackService.obterExecucao(listaExec[0].id);
          setDetalheExecucao(det);
        }
      } catch (err) {
        toast.error(err.response?.data?.error || "Erro ao carregar o Radar de Feedbacks.");
      } finally {
        setLoading(false);
      }
    };
    carregarInicial();
  }, [toast]);

  const selecionarExecucao = async (id, sessaoManualId) => {
    try {
      const det = await radarFeedbackService.obterExecucao(
        id,
        sessaoManualId ? { sessao_manual_id: sessaoManualId } : {}
      );
      setDetalheExecucao(det);
    } catch (err) {
      toast.error(err.response?.data?.error || "Não foi possível abrir a execução.");
    }
  };

  const handleExecutarAnalise = async (e) => {
    e.preventDefault();
    setExecutando(true);
    try {
      const payload = { fonte, modo };
      if (fonte === "avaliacoes" && idRestauranteFonte) {
        payload.id_restaurante = Number(idRestauranteFonte);
      }
      if (fonte === "manual") {
        const linhas = textoManualLote
          .split("\n")
          .map((l) => l.trim())
          .filter(Boolean);
        payload.itens = linhas.map((linha) => {
          const partes = linha.split("|").map((p) => p.trim());
          if (partes.length >= 4) {
            const notaNum = Number(partes[2]);
            return {
              restaurante: partes[0] || null,
              prato: partes[1] || null,
              nota: Number.isFinite(notaNum) ? notaNum : null,
              texto: partes.slice(3).join(" | "),
            };
          }
          return { texto: linha };
        });
      }

      const resultado = await radarFeedbackService.criarExecucao(payload);
      setDetalheExecucao(resultado);
      const listaAtualizada = await radarFeedbackService.listarExecucoes();
      setExecucoes(listaAtualizada);
      toast.success(
        `Análise concluída (${resultado.execucao.total_itens} avaliações em ${formatarTempo(
          resultado.execucao.tempo_processamento_ms
        )}).`
      );
    } catch (err) {
      toast.error(err.response?.data?.error || "Erro ao executar a análise.");
    } finally {
      setExecutando(false);
    }
  };

  const abrirModalRevisao = (analise) => {
    setAnaliseSelecionada(analise);
    setRevCategoria(analise.revisao_categoria || analise.ia_categoria || "outros");
    setRevPrioridade(analise.revisao_prioridade || analise.ia_prioridade || "baixa");
    setRevSuspeita(
      analise.revisao_suspeita_seguranca !== null && analise.revisao_suspeita_seguranca !== undefined
        ? Boolean(analise.revisao_suspeita_seguranca)
        : Boolean(analise.ia_suspeita_seguranca)
    );
    setRevComentario(analise.revisao_comentario || "");
    inicioRevisaoRef.current = marcarTempo();
  };

  const handleAprovarRapido = async (analise) => {
    if (!detalheExecucao) return;
    setAprovandoId(analise.id);
    try {
      await radarFeedbackService.revisarAnalise(analise.id, {
        categoria: analise.ia_categoria || "outros",
        prioridade: analise.ia_prioridade || "baixa",
        suspeita_seguranca: Boolean(analise.ia_suspeita_seguranca),
        comentario: "Classificação original da IA validada pela auditoria humana.",
        tempo_revisao_ms: 1200,
      });
      const atualizado = await radarFeedbackService.obterExecucao(detalheExecucao.execucao.id);
      setDetalheExecucao(atualizado);
      toast.success(`Decisão da IA aprovada em ${analise.origem_id}.`);
    } catch (err) {
      toast.error(err.response?.data?.error || "Erro ao aprovar classificação.");
    } finally {
      setAprovandoId(null);
    }
  };

  const handleSalvarRevisao = async (e) => {
    e.preventDefault();
    if (!analiseSelecionada || !detalheExecucao) return;
    setSalvandoRevisao(true);
    try {
      const decorrido = inicioRevisaoRef.current
        ? Math.max(100, Math.round(marcarTempo() - inicioRevisaoRef.current))
        : 1000;
      await radarFeedbackService.revisarAnalise(analiseSelecionada.id, {
        categoria: revCategoria,
        prioridade: revPrioridade,
        suspeita_seguranca: revSuspeita,
        comentario: revComentario,
        tempo_revisao_ms: decorrido,
      });
      const atualizado = await radarFeedbackService.obterExecucao(detalheExecucao.execucao.id);
      setDetalheExecucao(atualizado);
      setAnaliseSelecionada(null);
      toast.success(`Revisão salva (${formatarTempo(decorrido)} registrados).`);
    } catch (err) {
      toast.error(err.response?.data?.error || "Erro ao salvar revisão.");
    } finally {
      setSalvandoRevisao(false);
    }
  };

  // Fluxo de sessão manual cronometrada
  const iniciarSessaoManual = () => {
    if (!demoItens.length) return;
    setRespostasManuais([]);
    setIndiceManual(0);
    setManualCatAtual("qualidade_preparo");
    setManualPriAtual("media");
    setSessaoManualAtiva(true);
    inicioItemManualRef.current = marcarTempo();
  };

  const registrarPassoManual = async () => {
    const amostra = demoItens.slice(0, tamanhoAmostraManual);
    const itemAtual = amostra[indiceManual];
    const agora = marcarTempo();
    const tempoMs = Math.max(200, Math.round(agora - (inicioItemManualRef.current || agora)));
    const novas = [
      ...respostasManuais,
      {
        origem_id: itemAtual.origem_id,
        categoria: manualCatAtual,
        prioridade: manualPriAtual,
        tempo_ms: tempoMs,
      },
    ];
    setRespostasManuais(novas);

    if (indiceManual + 1 < amostra.length) {
      setIndiceManual(indiceManual + 1);
      inicioItemManualRef.current = marcarTempo();
      return;
    }

    setSalvandoSessaoManual(true);
    try {
      const novaSessao = await radarFeedbackService.registrarSessaoManual({
        classificacoes: novas,
      });
      const listaSessoes = await radarFeedbackService.listarSessoesManuais();
      setSessoesManuais(listaSessoes);
      setSessaoManualAtiva(false);
      if (detalheExecucao) {
        const det = await radarFeedbackService.obterExecucao(detalheExecucao.execucao.id, {
          sessao_manual_id: novaSessao.id,
        });
        setDetalheExecucao(det);
      }
      toast.success("Sessão de classificação manual registrada!");
    } catch (err) {
      toast.error(err.response?.data?.error || "Erro ao salvar sessão manual.");
    } finally {
      setSalvandoSessaoManual(false);
    }
  };

  const analises = useMemo(() => detalheExecucao?.analises || [], [detalheExecucao]);
  const indicadores = detalheExecucao?.indicadores;
  const avaliacaoRef = detalheExecucao?.avaliacao_referencia;
  const comparacaoTempo = detalheExecucao?.comparacao_tempo;

  const restaurantesUnicos = useMemo(
    () => [...new Set(analises.map((a) => a.restaurante).filter(Boolean))],
    [analises]
  );
  const pratosUnicos = useMemo(
    () => [...new Set(analises.map((a) => a.prato).filter(Boolean))],
    [analises]
  );

  const analisesFiltradas = useMemo(() => {
    return analises.filter((a) => {
      const cat = categoriaEfetiva(a);
      const pri = prioridadeEfetiva(a);
      if (filtroCategoria !== "todas" && cat !== filtroCategoria) return false;
      if (filtroPrioridade !== "todas" && pri !== filtroPrioridade) return false;
      if (filtroRestaurante !== "todos" && a.restaurante !== filtroRestaurante) return false;
      if (filtroPrato !== "todos" && a.prato !== filtroPrato) return false;
      if (filtroStatus === "pendentes_revisao" && !(a.requer_revisao && !a.revisado_em)) return false;
      if (filtroStatus === "requer_revisao" && !a.requer_revisao) return false;
      if (filtroStatus === "revisadas" && !a.revisado_em) return false;
      if (filtroStatus === "seguranca" && !a.ia_suspeita_seguranca && !a.revisao_suspeita_seguranca) return false;
      if (filtroStatus === "ambiguas" && !a.ia_ambigua) return false;
      if (filtroStatus === "evidencia_invalida" && a.ia_evidencia_valida !== false) return false;
      if (buscaTexto.trim()) {
        const termo = buscaTexto.toLowerCase();
        const alvo = `${a.origem_id} ${a.texto} ${a.ia_resumo || ""} ${a.restaurante || ""} ${a.prato || ""}`.toLowerCase();
        if (!alvo.includes(termo)) return false;
      }
      return true;
    });
  }, [analises, filtroCategoria, filtroPrioridade, filtroRestaurante, filtroPrato, filtroStatus, buscaTexto]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F8EDDB]/30 flex items-center justify-center">
        <span className="text-[#C13D33] font-sans text-base font-semibold">
          Carregando Radar de Feedbacks...
        </span>
      </div>
    );
  }

  const tipoUsuario = (perfil?.tipoUsuario || "").toLowerCase();
  if (tipoUsuario !== "dono" && tipoUsuario !== "admin") {
    return (
      <div className="min-h-screen bg-[#F8EDDB]/30 flex flex-col font-sans text-black">
        <Navbar onMenuClick={() => setIsSidebarOpen(true)} hideSearch={true} hideFilter={true} />
        <main className="flex-1 max-w-2xl mx-auto px-6 py-16 text-center">
          <h1 className="text-2xl font-bold text-[#C13D33] font-serif italic mb-3">Acesso restrito</h1>
          <p className="text-sm text-black/70 mb-6 font-sans">
            O Radar de Feedbacks é uma área de análise interna exclusiva para donos de restaurantes e administradores.
          </p>
          <button
            onClick={() => navigate("/home")}
            className="px-5 py-2.5 rounded-lg bg-[#C13D33] text-white font-semibold text-sm cursor-pointer font-sans"
          >
            Voltar ao Início
          </button>
        </main>
      </div>
    );
  }

  const maxCatCount = Math.max(
    1,
    ...Object.values(indicadores?.por_categoria || {})
  );

  const totalAnalisadas = Math.max(1, indicadores?.total || 1);
  const qtdAlta = indicadores?.por_prioridade?.alta || 0;
  const qtdMedia = indicadores?.por_prioridade?.media || 0;
  const qtdBaixa = indicadores?.por_prioridade?.baixa || 0;
  const pctAlta = Math.round((qtdAlta / totalAnalisadas) * 100);
  const pctMedia = Math.round((qtdMedia / totalAnalisadas) * 100);
  const pctBaixa = Math.max(0, 100 - pctAlta - pctMedia);

  const taxaSucessoPct = indicadores?.total
    ? Math.round((indicadores.analisadas_com_sucesso / indicadores.total) * 100)
    : 0;
  const latenciaMediaMs = indicadores?.total
    ? Math.round((detalheExecucao?.execucao?.tempo_processamento_ms || 0) / indicadores.total)
    : 0;

  const qtdPositivosNeutros =
    (indicadores?.por_sentimento?.positivo || 0) + (indicadores?.por_sentimento?.neutro || 0);
  const qtdAtencao =
    (indicadores?.por_sentimento?.negativo || 0) + (indicadores?.por_sentimento?.misto || 0);
  const pctPositivos = Math.round((qtdPositivosNeutros / totalAnalisadas) * 100);
  const pctAtencao = Math.max(0, 100 - pctPositivos);

  const renderBadgeNota = (nota) => {
    if (nota === null || nota === undefined) {
      return (
        <span className="inline-flex items-center justify-center w-9 h-7 rounded-md bg-black/5 text-black/60 text-xs font-bold font-sans">
          —
        </span>
      );
    }
    const valor = Number(nota).toFixed(1);
    if (nota <= 2) {
      return (
        <span className="inline-flex items-center justify-center w-9 h-7 rounded-md bg-[#C13D33] text-white text-xs font-bold font-sans shadow-2xs">
          {valor}
        </span>
      );
    }
    if (nota <= 3) {
      return (
        <span className="inline-flex items-center justify-center w-9 h-7 rounded-md bg-[#4A3C24] text-white text-xs font-bold font-sans shadow-2xs">
          {valor}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center justify-center w-9 h-7 rounded-md bg-[#F5E6CA] text-[#4A3C24] text-xs font-bold font-sans">
        {valor}
      </span>
    );
  };

  const renderBlocoAuditoriaDecisoes = (limiteLinhas = null) => {
    const listaExibida = limiteLinhas ? analisesFiltradas.slice(0, limiteLinhas) : analisesFiltradas;

    return (
      <div
        ref={secaoTabelaRef}
        className="bg-white rounded-2xl border border-black/10 p-5 shadow-xs flex flex-col gap-4"
      >
        {/* Cabeçalho da Auditoria */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-black font-sans">
              Evidências Literais & Auditoria de Decisões
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2 font-sans">
            <div className="relative min-w-[220px]">
              <input
                type="text"
                placeholder="Pesquisar termo, prato ou restaurante..."
                value={buscaTexto}
                onChange={(e) => setBuscaTexto(e.target.value)}
                className="w-full h-9 pl-8 pr-3 rounded-lg border border-black/15 bg-white focus:border-[#C13D33] outline-none text-xs text-black"
              />
              <svg
                className="w-3.5 h-3.5 text-black/40 absolute left-2.5 top-1/2 -translate-y-1/2"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth="2"
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
            </div>

            <select
              value={filtroCategoria}
              onChange={(e) => setFiltroCategoria(e.target.value)}
              className="h-9 rounded-lg border border-black/15 bg-white px-2.5 text-xs text-black outline-none"
            >
              <option value="todas">Todas as categorias</option>
              {Object.entries(ROTULOS_CATEGORIA).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>

            <select
              value={filtroPrioridade}
              onChange={(e) => setFiltroPrioridade(e.target.value)}
              className="h-9 rounded-lg border border-black/15 bg-white px-2.5 text-xs text-black outline-none"
            >
              <option value="todas">Todas as prioridades</option>
              <option value="alta">Prioridade Alta</option>
              <option value="media">Prioridade Média</option>
              <option value="baixa">Prioridade Baixa</option>
            </select>

            <select
              value={filtroRestaurante}
              onChange={(e) => setFiltroRestaurante(e.target.value)}
              className="h-9 rounded-lg border border-black/15 bg-white px-2.5 text-xs text-black outline-none"
            >
              <option value="todos">Todos os restaurantes</option>
              {restaurantesUnicos.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>

            <select
              value={filtroStatus}
              onChange={(e) => setFiltroStatus(e.target.value)}
              className="h-9 rounded-lg border border-black/15 bg-white px-2.5 text-xs text-black outline-none"
            >
              <option value="todos">Todos os status</option>
              <option value="pendentes_revisao">Pendentes de revisão</option>
              <option value="requer_revisao">Exigem revisão</option>
              <option value="revisadas">Já revisadas</option>
              <option value="seguranca">Suspeita Seg. Alimentar</option>
              <option value="ambiguas">Avaliações ambíguas</option>
              <option value="evidencia_invalida">Evidência inválida</option>
            </select>

            {(filtroCategoria !== "todas" ||
              filtroPrioridade !== "todas" ||
              filtroRestaurante !== "todos" ||
              filtroPrato !== "todos" ||
              filtroStatus !== "todos" ||
              buscaTexto.trim() !== "") && (
              <button
                type="button"
                onClick={() => {
                  setFiltroCategoria("todas");
                  setFiltroPrioridade("todas");
                  setFiltroRestaurante("todos");
                  setFiltroPrato("todos");
                  setFiltroStatus("todos");
                  setBuscaTexto("");
                }}
                className="h-9 px-3 rounded-lg border border-[#C13D33]/30 text-[#C13D33] hover:bg-[#C13D33]/10 text-xs font-semibold cursor-pointer"
              >
                Limpar filtros
              </button>
            )}
          </div>
        </div>

        {/* Tabela de auditoria */}
        <div className="overflow-x-auto font-sans">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-black/2 border-y border-black/10 text-left text-[11px] font-bold uppercase tracking-wider text-black/60">
                <th className="py-2.5 pl-3 pr-2">ID / Restaurante</th>
                <th className="py-2.5 px-2">Categoria & Severidade</th>
                <th className="py-2.5 px-2">Evidência Extraída (Literal)</th>
                <th className="py-2.5 px-2 text-center">Nota</th>
                <th className="py-2.5 pl-2 pr-3 text-right">Ação de Auditoria</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-black/5">
              {listaExibida.map((a) => {
                const catFinal = categoriaEfetiva(a);
                const priFinal = prioridadeEfetiva(a);
                const foiEditada =
                  a.revisado_em &&
                  (a.revisao_categoria !== a.ia_categoria ||
                    a.revisao_prioridade !== a.ia_prioridade);
                const pillCat =
                  ESTILO_PILL_CATEGORIA[catFinal] || ESTILO_PILL_CATEGORIA.outros;

                return (
                  <tr
                    key={a.id}
                    className="align-top hover:bg-[#F8EDDB]/20 transition-colors"
                  >
                    {/* Coluna 1: ID / Restaurante */}
                    <td className="py-3 pl-3 pr-2 whitespace-nowrap">
                      <div className="font-bold text-[13px] text-black">
                        {(a.restaurante || "Restaurante").replace(" (fictício)", "")}
                      </div>
                      <div className="text-[11px] text-black/55 mt-0.5">
                        {a.origem_id} {a.prato ? `• ${a.prato}` : ""}
                      </div>
                      {a.revisado_em && (
                        <span
                          className={`inline-block mt-1 px-2 py-0.5 rounded text-[10px] font-semibold ${
                            foiEditada
                              ? "bg-red-100 text-red-800"
                              : "bg-emerald-100 text-emerald-900 border border-emerald-200"
                          }`}
                        >
                          {foiEditada ? "✎ Corrigido por humano" : "✓ Validado por humano"}
                        </span>
                      )}
                    </td>

                    {/* Coluna 2: Categoria & Severidade */}
                    <td className="py-3 px-2 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-[11px] font-semibold ${pillCat}`}
                      >
                        {priFinal === "alta" && <span className="text-[10px]">•</span>}
                        {ROTULOS_CURTOS_CATEGORIA[catFinal] || catFinal}
                      </span>
                      <div className={`text-[11px] mt-1 ${COR_PRIORIDADE_TEXTO[priFinal] || ""}`}>
                        {ROTULOS_PRIORIDADE_LONGO[priFinal] || priFinal}
                      </div>
                      {foiEditada && (
                        <div className="text-[10px] text-black/40 line-through mt-0.5">
                          IA: {ROTULOS_CURTOS_CATEGORIA[a.ia_categoria] || a.ia_categoria} ({a.ia_prioridade})
                        </div>
                      )}
                      <div className="flex flex-wrap gap-1 mt-1">
                        {(a.ia_suspeita_seguranca || a.revisao_suspeita_seguranca) && (
                          <span className="px-1.5 py-0.5 rounded bg-[#C13D33] text-white text-[9px] font-bold uppercase tracking-wide">
                            Suspeita Sanitária
                          </span>
                        )}
                        {a.ia_ambigua && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 text-[9px] font-semibold">
                            Ambígua
                          </span>
                        )}
                        {a.ia_evidencia_valida === false && (
                          <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 text-[9px] font-bold">
                            Evidência não literal
                          </span>
                        )}
                      </div>
                    </td>

                    {/* Coluna 3: Evidência Extraída (Literal) */}
                    <td className="py-3 px-2 max-w-lg">
                      <div className="bg-[#F8EDDB]/50 border-l-2 border-[#C13D33]/60 px-3 py-2 rounded-r-lg text-black/90 italic text-xs leading-relaxed">
                        &ldquo;{a.ia_evidencia || a.texto}&rdquo;
                      </div>
                      {a.ia_evidencia && a.ia_evidencia !== a.texto && (
                        <p className="text-[11px] text-black/60 mt-1 leading-snug">
                          <span className="font-semibold text-black/70">Texto completo:</span> {a.texto}
                        </p>
                      )}
                      {a.ia_acao_recomendada && (
                        <p className="text-[11px] text-black/60 mt-1">
                          <strong className="text-black/75">Ação sugerida:</strong> {a.ia_acao_recomendada}
                        </p>
                      )}
                    </td>

                    {/* Coluna 4: Nota */}
                    <td className="py-3 px-2 text-center whitespace-nowrap">
                      {renderBadgeNota(a.nota)}
                    </td>

                    {/* Coluna 5: Ação de Auditoria */}
                    <td className="py-3 pl-2 pr-3 whitespace-nowrap text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={aprovandoId === a.id}
                          onClick={() => handleAprovarRapido(a)}
                          className="px-3 py-1.5 rounded-lg border border-black/15 bg-white hover:bg-black/5 text-black font-semibold text-xs cursor-pointer transition-colors disabled:opacity-50"
                        >
                          {aprovandoId === a.id ? "..." : "Aprovar IA"}
                        </button>
                        <button
                          type="button"
                          onClick={() => abrirModalRevisao(a)}
                          className="px-3 py-1.5 rounded-lg bg-red-100 hover:bg-[#C13D33] text-[#C13D33] hover:text-white font-semibold text-xs cursor-pointer transition-colors"
                        >
                          Corrigir
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Rodapé da tabela */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 border-t border-black/10 text-xs text-black/60 font-sans">
          <span>
            Exibindo <strong>{listaExibida.length}</strong> de{" "}
            <strong>{analisesFiltradas.length}</strong> avaliações filtradas (total no lote:{" "}
            {analises.length})
          </span>
          {limiteLinhas && analisesFiltradas.length > limiteLinhas && (
            <button
              type="button"
              onClick={() => setAbaAtiva("tabela")}
              className="text-[#C13D33] font-bold hover:underline cursor-pointer"
            >
              Ver todas as {analisesFiltradas.length} avaliações na aba de Auditoria Completa →
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-[#F8EDDB]/30 flex flex-col font-sans text-black">
      <Navbar
        onMenuClick={() => setIsSidebarOpen(true)}
        userPhoto={perfil?.foto_perfil}
        hideSearch={true}
        hideFilter={true}
      />
      <Sidebar
        activeItem="Radar de Feedbacks"
        isOpen={isSidebarOpen}
        navItems={["Início", "Radar de Feedbacks", "Meu Perfil", "Sobre nós"]}
        onClose={() => setIsSidebarOpen(false)}
        onSelect={(item) => {
          if (item === "Início") navigate("/home");
          if (item === "Radar de Feedbacks") navigate("/radar-feedbacks");
          if (item === "Meu Perfil") navigate("/perfil");
          if (item === "Sobre nós") navigate("/sobre-nos");
        }}
      />

      <main className="flex-1 max-w-[1240px] w-full mx-auto px-4 md:px-6 py-6 flex flex-col gap-6">
        {/* CABEÇALHO PADRÃO SABOR BRASILEIRO */}
        <section className="flex flex-col gap-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <h1 className="text-2xl md:text-3xl font-extrabold text-[#C13D33] font-serif italic">
                Radar de Feedbacks
              </h1>
            </div>

            {detalheExecucao && (
              <div
                className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border text-xs font-sans font-semibold self-start md:self-auto ${
                  detalheExecucao.execucao.simulado
                    ? "bg-amber-50 border-amber-300 text-amber-900"
                    : "bg-emerald-50 border-emerald-300 text-emerald-900"
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    detalheExecucao.execucao.simulado ? "bg-amber-500" : "bg-emerald-600"
                  }`}
                />
                <span>
                  {detalheExecucao.execucao.simulado
                    ? `Modo Simulado (Regras) • ${formatarTempo(
                        detalheExecucao.execucao.tempo_processamento_ms
                      )} • ${detalheExecucao.execucao.total_itens} avaliações`
                    : `Análise Gemini (${detalheExecucao.execucao.modelo}) • ${formatarTempo(
                        detalheExecucao.execucao.tempo_processamento_ms
                      )} • ${detalheExecucao.execucao.total_itens} avaliações`}
                </span>
              </div>
            )}
          </div>

          {/* Barra de Controles de Execução */}
          <form
            onSubmit={handleExecutarAnalise}
            className="bg-white rounded-2xl border border-black/10 p-4 shadow-xs grid grid-cols-1 md:grid-cols-12 gap-3 items-end font-sans"
          >
            <div className="md:col-span-3 flex flex-col gap-1">
              <label className="text-[11px] font-bold uppercase tracking-wider text-black/60">
                Fonte de Avaliações
              </label>
              <select
                value={fonte}
                onChange={(e) => setFonte(e.target.value)}
                className="h-10 rounded-lg border border-black/15 bg-white px-3 text-xs font-medium text-black outline-none focus:border-[#C13D33]"
              >
                <option value="demo">Dataset rotulado (54 avaliações - demo)</option>
                <option value="avaliacoes">Avaliações cadastradas no banco</option>
                <option value="manual">Lote manual (colar textos)</option>
              </select>
            </div>

            <div className="md:col-span-4 flex flex-col gap-1">
              <label className="text-[11px] font-bold uppercase tracking-wider text-black/60">
                Motor de Classificação
              </label>
              <select
                value={modo}
                onChange={(e) => setModo(e.target.value)}
                className="h-10 rounded-lg border border-black/15 bg-white px-3 text-xs font-medium text-black outline-none focus:border-[#C13D33]"
              >
                <option value="gemini" disabled={!config?.gemini_configurado}>
                  Google Gemini API ({config?.gemini_configurado ? (config.modelo_gemini || "gemini-3.5-flash-lite") : "GEMINI_API_KEY ausente"})
                </option>
                <option value="simulado">Simulado (baseline por palavras-chave)</option>
              </select>
            </div>

            <div className="md:col-span-3 flex flex-col gap-1">
              <label className="text-[11px] font-bold uppercase tracking-wider text-black/60">
                Histórico de Execuções
              </label>
              <select
                value={detalheExecucao?.execucao?.id || ""}
                onChange={(e) => e.target.value && selecionarExecucao(Number(e.target.value))}
                className="h-10 rounded-lg border border-black/15 bg-white px-3 text-xs font-medium text-black outline-none focus:border-[#C13D33]"
              >
                {execucoes.length === 0 && <option value="">Nenhuma execução registrada</option>}
                {execucoes.map((ex) => (
                  <option key={ex.id} value={ex.id}>
                    #{ex.id} • {ex.modo !== "simulado" ? "Produção" : "Simulado"} • {ex.fonte} ({ex.total_itens} itens)
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2">
              <button
                type="submit"
                disabled={executando}
                className="w-full h-10 px-4 rounded-lg bg-[#C13D33] hover:bg-[#a6332a] disabled:opacity-50 text-white font-semibold text-xs cursor-pointer transition-colors flex items-center justify-center gap-2"
              >
                <svg
                  className={`w-3.5 h-3.5 ${executando ? "animate-spin" : ""}`}
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth="2.2"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
                  />
                </svg>
                <span>{executando ? "Analisando..." : "Executar Análise"}</span>
              </button>
            </div>

            {fonte === "avaliacoes" && (perfil?.restaurantes?.length > 0 || tipoUsuario === "admin") && (
              <div className="md:col-span-12 flex flex-col gap-1 pt-2 border-t border-black/10">
                <label className="text-[11px] font-bold uppercase tracking-wider text-black/60">
                  Filtrar restaurante do banco (opcional)
                </label>
                <select
                  value={idRestauranteFonte}
                  onChange={(e) => setIdRestauranteFonte(e.target.value)}
                  className="h-9 max-w-xs rounded-lg border border-black/15 bg-white px-3 text-xs"
                >
                  <option value="">Todos os restaurantes permitidos</option>
                  {(perfil?.restaurantes || []).map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.nome}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {fonte === "manual" && (
              <div className="md:col-span-12 flex flex-col gap-1 pt-2 border-t border-black/10">
                <label className="text-xs font-semibold text-black/70">
                  Insira uma avaliação por linha (formato opcional:{" "}
                  <code className="bg-[#F8EDDB]/60 px-1.5 py-0.5 rounded">
                    Restaurante | Prato | Nota | Comentário
                  </code>
                  )
                </label>
                <textarea
                  rows={3}
                  value={textoManualLote}
                  onChange={(e) => setTextoManualLote(e.target.value)}
                  className="w-full rounded-lg border border-black/15 bg-white focus:border-[#C13D33] p-2.5 text-xs font-mono outline-none"
                />
              </div>
            )}
          </form>
        </section>

        {!detalheExecucao ? (
          <section className="bg-white rounded-2xl border border-black/10 p-10 text-center">
            <p className="text-base font-bold text-black">
              Nenhuma execução carregada ainda.
            </p>
            <p className="text-sm text-black/60 mt-1">
              Clique em <strong>Executar Análise</strong> acima para processar as 54 avaliações fictícias de demonstração.
            </p>
          </section>
        ) : (
          <>
            {/* BENTO GRID DE INDICADORES (NÚMEROS COM FONTE SANS) */}
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              {/* Card Principal Esquerdo: Suspeita Seg. Alimentar */}
              <div className="lg:col-span-4 lg:row-span-2 bg-white rounded-2xl border border-black/10 border-l-4 border-l-[#C13D33] p-5 shadow-xs flex flex-col justify-between gap-4">
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-red-100 text-red-800 text-[10px] font-sans font-bold uppercase tracking-wider">
                        ⚠ Urgente • Protocolo Sanitário
                      </span>
                      <h2 className="text-lg font-bold text-[#C13D33] font-sans mt-2.5">
                        Suspeita Seg. Alimentar
                      </h2>
                    </div>
                    <span className="text-5xl font-extrabold text-[#C13D33] font-sans leading-none">
                      {indicadores.suspeitas_seguranca}
                    </span>
                  </div>

                  <p className="text-xs text-black/65 font-sans leading-relaxed mt-3">
                    Casos sinalizados para averiguação imediata (não comprovados). Risco de contaminação, corpo estranho ou conservação imprópria reportados por clientes.
                  </p>
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-black/10 font-sans">
                  <button
                    type="button"
                    onClick={() => {
                      setFiltroStatus("seguranca");
                      setFiltroCategoria("todas");
                      secaoTabelaRef.current?.scrollIntoView({ behavior: "smooth" });
                    }}
                    className="px-3.5 py-1.5 rounded-lg bg-[#C13D33] hover:bg-[#a6332a] text-white text-xs font-semibold cursor-pointer transition-colors inline-flex items-center gap-1.5"
                  >
                    <span>Revisar Ocorrências</span>
                    <span>→</span>
                  </button>
                  <span className="text-[11px] font-medium text-black/55">
                    100% de prioridade alta
                  </span>
                </div>
              </div>

              {/* Card Superior Central: Prioridade Crítica */}
              <div className="lg:col-span-4 bg-white rounded-2xl border border-black/10 p-5 shadow-xs flex flex-col justify-between font-sans">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-black/55">
                    Prioridade Crítica
                  </span>
                  <span className="w-2.5 h-2.5 rounded-full bg-[#C13D33]" />
                </div>

                <div className="my-2">
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-3xl font-extrabold text-[#C13D33] font-sans">
                      {qtdAlta}
                    </span>
                    <span className="text-xs text-black/55">
                      de {indicadores.total} ocorrências
                    </span>
                  </div>

                  <div className="w-full h-2 rounded-full bg-black/5 overflow-hidden flex mt-2.5">
                    <div
                      className="h-full bg-[#C13D33]"
                      style={{ width: `${pctAlta}%` }}
                      title={`Alta: ${qtdAlta}`}
                    />
                    <div
                      className="h-full bg-amber-500"
                      style={{ width: `${pctMedia}%` }}
                      title={`Média: ${qtdMedia}`}
                    />
                    <div
                      className="h-full bg-gray-200"
                      style={{ width: `${pctBaixa}%` }}
                      title={`Baixa: ${qtdBaixa}`}
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between text-[11px] text-black/60 pt-2 border-t border-black/5">
                  <span>
                    Média: <strong className="text-black font-sans">{qtdMedia}</strong>
                  </span>
                  <span>•</span>
                  <span>
                    Baixa: <strong className="text-black font-sans">{qtdBaixa}</strong>
                  </span>
                </div>
              </div>

              {/* Card Superior Direito: Triagem Pendente */}
              <div className="lg:col-span-4 bg-white rounded-2xl border border-black/10 p-5 shadow-xs flex flex-col justify-between font-sans">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-black/55">
                    Triagem Pendente
                  </span>
                </div>

                <div className="my-2">
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-3xl font-extrabold text-black font-sans">
                      {indicadores.requer_revisao}
                    </span>
                    <span className="text-xs text-black/55">avaliações</span>
                  </div>
                  <p className="text-[11px] text-black/65 mt-1 leading-snug">
                    Amostras limítrofes entre crítica construtiva, ambiguidade e risco de reputação.
                  </p>
                </div>

                <div className="flex items-center justify-between text-[11px] text-black/60 pt-2 border-t border-black/5">
                  <span>
                    ⏳ Pendentes: <strong className="text-black font-sans">{indicadores.pendentes_revisao}</strong> • Revisadas:{" "}
                    <strong className="text-emerald-700 font-sans">{indicadores.revisadas}</strong>
                  </span>
                </div>
              </div>

              {/* Card Inferior Central: Confiabilidade do Processamento */}
              <div className="lg:col-span-4 bg-white rounded-2xl border border-black/10 p-5 shadow-xs flex flex-col justify-between font-sans">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-black/55">
                    Confiabilidade do Processamento
                  </span>
                  <span className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-800 flex items-center justify-center text-xs font-bold font-sans">
                    ✓
                  </span>
                </div>

                <div className="my-2">
                  <div className="flex items-center gap-2">
                    <span className="text-3xl font-extrabold text-black font-sans">
                      {indicadores.analisadas_com_sucesso}
                      <span className="text-lg font-normal text-black/50">/{indicadores.total}</span>
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10px] font-bold font-sans">
                      {taxaSucessoPct}% Sucesso
                    </span>
                  </div>
                  <p className="text-[11px] text-black/65 mt-1 leading-snug">
                    {indicadores.falhas === 0
                      ? "Zero falhas de formatação ou timeout na extração estruturada."
                      : `${indicadores.falhas} falha(s) registradas durante a extração.`}
                  </p>
                </div>

                <div className="text-[11px] text-black/55 pt-2 border-t border-black/5">
                  Tempo total: {formatarTempo(detalheExecucao.execucao.tempo_processamento_ms)} • Média:{" "}
                  {latenciaMediaMs}ms/item
                </div>
              </div>

              {/* Card Inferior Direito: Qualidade do Algoritmo */}
              <div className="lg:col-span-4 bg-white rounded-2xl border border-black/10 p-5 shadow-xs flex flex-col justify-between font-sans">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-black/55">
                    Qualidade do Algoritmo
                  </span>
                  <span className="text-xs text-black/50">⚙</span>
                </div>

                <div className="grid grid-cols-2 gap-4 my-2">
                  <div>
                    <span className="text-[11px] text-black/55 block">Ambiguidade</span>
                    <div className="flex items-baseline gap-1 mt-0.5">
                      <span className="text-2xl font-extrabold text-black font-sans">
                        {indicadores.ambiguas}
                      </span>
                      <span className="text-[11px] text-black/55">
                        / {indicadores.evidencias_invalidas} inválida
                      </span>
                    </div>
                  </div>

                  <div>
                    <span className="text-[11px] text-black/55 block">Correções</span>
                    <div className="flex items-baseline gap-1 mt-0.5">
                      <span className="text-2xl font-extrabold text-emerald-700 font-sans">
                        {indicadores.corrigidas}
                      </span>
                      <span className="text-[11px] text-black/55">humanas</span>
                    </div>
                  </div>
                </div>

                <div className="text-[11px] text-black/55 pt-2 border-t border-black/5">
                  {avaliacaoRef
                    ? `Acurácia IA (flexível): ${formatarPct(
                        avaliacaoRef.ia.acuracia_categoria_flexivel.valor
                      )} • Estrita: ${formatarPct(avaliacaoRef.ia.acuracia_categoria.valor)}`
                    : `Evidências válidas: ${
                        indicadores.analisadas_com_sucesso - indicadores.evidencias_invalidas
                      }/${indicadores.analisadas_com_sucesso}`}
                </div>
              </div>
            </section>

            {/* ABAS */}
            <div className="flex flex-wrap gap-4 border-b border-black/10 font-sans">
              {[
                { id: "painel", rotulo: "1. Problemas Recorrentes & Indicadores" },
                { id: "tabela", rotulo: `2. Avaliações & Revisão Humana (${analises.length})` },
                { id: "metricas", rotulo: "3. Auditoria & Métricas IA" },
              ].map((aba) => {
                const ativa = abaAtiva === aba.id;
                return (
                  <button
                    key={aba.id}
                    type="button"
                    onClick={() => setAbaAtiva(aba.id)}
                    className={`pb-2.5 text-xs md:text-sm font-bold cursor-pointer transition-colors relative ${
                      ativa
                        ? "text-[#C13D33]"
                        : "text-black/60 hover:text-black"
                    }`}
                  >
                    {aba.rotulo}
                    {ativa && (
                      <span className="absolute bottom-0 left-0 right-0 h-[2px] bg-[#C13D33] rounded-full" />
                    )}
                  </button>
                );
              })}
            </div>

            {/* ABA 1: PROBLEMAS RECORRENTES + VOLUME + TABELAS + EVIDÊNCIAS */}
            {abaAtiva === "painel" && (
              <div className="flex flex-col gap-6">
                <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                  {/* Card Esquerdo: Problemas Recorrentes por Categoria */}
                  <div className="lg:col-span-7 bg-white rounded-2xl border border-black/10 p-5 shadow-xs flex flex-col justify-between gap-4">
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <h2 className="text-base font-bold text-black font-sans">
                          Problemas Recorrentes por Categoria
                        </h2>
                      </div>
                      <p className="text-xs text-black/55 mt-1 font-sans">
                        Categorias com incidência negativa. Clique na barra para isolar as evidências textuais na tabela abaixo.
                      </p>

                      {indicadores.problemas_recorrentes.length === 0 ? (
                        <p className="text-xs text-black/50 py-6 text-center font-sans">
                          Nenhum problema recorrente identificado neste lote.
                        </p>
                      ) : (
                        <div className="flex flex-col gap-2.5 mt-3.5 font-sans">
                          {indicadores.problemas_recorrentes.map((p) => {
                            const largura = Math.round((p.quantidade / indicadores.total) * 100);
                            const selecionada = filtroCategoria === p.categoria;
                            const corBarra =
                              p.categoria === "higiene_seguranca_alimentar"
                                ? "bg-[#C13D33]"
                                : p.alta > 0
                                ? "bg-amber-600"
                                : "bg-[#4A3C24]";

                            return (
                              <button
                                key={p.categoria}
                                type="button"
                                onClick={() => {
                                  setFiltroCategoria(
                                    filtroCategoria === p.categoria ? "todas" : p.categoria
                                  );
                                  secaoTabelaRef.current?.scrollIntoView({ behavior: "smooth" });
                                }}
                                className={`text-left w-full p-3 rounded-xl border transition-all cursor-pointer ${
                                  selecionada
                                    ? "bg-[#F8EDDB]/40 border-[#C13D33]"
                                    : "bg-white border-black/10 hover:border-black/25"
                                }`}
                              >
                                <div className="flex items-start justify-between gap-2 mb-1.5">
                                  <div className="flex items-center gap-2 font-bold text-xs text-black">
                                    <IconeCategoria categoria={p.categoria} />
                                    <span>{ROTULOS_CATEGORIA[p.categoria] || p.categoria}</span>
                                  </div>
                                  <div className="text-right text-[11px] leading-tight shrink-0 font-sans">
                                    <span className="font-bold text-black block">
                                      {p.quantidade} ocorrências
                                    </span>
                                    {p.alta > 0 ? (
                                      <span className="text-[#C13D33] font-semibold text-[10px]">
                                        ({p.alta} de alta prioridade)
                                      </span>
                                    ) : (
                                      <span className="text-black/55 text-[10px]">
                                        (prioridade média)
                                      </span>
                                    )}
                                  </div>
                                </div>

                                <div className="w-full h-2 rounded-full bg-black/5 overflow-hidden mb-2">
                                  <div
                                    className={`h-full rounded-full ${corBarra}`}
                                    style={{ width: `${Math.max(largura * 2.2, 10)}%` }}
                                  />
                                </div>

                                {p.restaurantes.length > 0 && (
                                  <div className="flex flex-wrap gap-1">
                                    {p.restaurantes.map((rest) => (
                                      <span
                                        key={rest}
                                        className="px-2 py-0.5 rounded bg-[#F5E6CA]/60 text-[#4A3C24] text-[10px] font-semibold"
                                      >
                                        {rest.replace(" (fictício)", "")}
                                      </span>
                                    ))}
                                  </div>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center justify-between pt-2.5 border-t border-black/10 text-xs font-sans">
                      <span className="text-black/55">Clique para redefinir:</span>
                      <button
                        type="button"
                        onClick={() => {
                          setFiltroCategoria("todas");
                          setFiltroStatus("todos");
                        }}
                        className="text-[#C13D33] font-bold hover:underline cursor-pointer"
                      >
                        ↻ Mostrar todas ({indicadores.total})
                      </button>
                    </div>
                  </div>

                  {/* Card Direito: Volume Total por Categoria */}
                  <div className="lg:col-span-5 bg-white rounded-2xl border border-black/10 p-5 shadow-xs flex flex-col justify-between gap-4">
                    <div>
                      <h2 className="text-base font-bold text-black font-sans">
                        Volume Total por Categoria
                      </h2>
                      <p className="text-xs text-black/55 mt-1 font-sans">
                        Distribuição global das {indicadores.analisadas_com_sucesso} avaliações classificadas (elogios, críticas e sugestões).
                      </p>

                      <div className="flex flex-col gap-2.5 mt-4 font-sans">
                        {Object.entries(ROTULOS_CATEGORIA)
                          .map(([cod, rotulo]) => ({
                            cod,
                            rotulo,
                            qtd: indicadores.por_categoria?.[cod] || 0,
                          }))
                          .sort((a, b) => b.qtd - a.qtd)
                          .map(({ cod, rotulo, qtd }) => {
                            const pctLargura = Math.round((qtd / maxCatCount) * 100);
                            const ehSeguranca = cod === "higiene_seguranca_alimentar";
                            return (
                              <div key={cod} className="flex items-center gap-2.5 text-xs">
                                <span className="w-40 truncate font-medium text-black/75">
                                  {rotulo}
                                </span>
                                <div className="flex-1 h-2 bg-black/5 rounded-full overflow-hidden">
                                  <div
                                    className={`h-full rounded-full ${
                                      ehSeguranca ? "bg-[#C13D33]" : "bg-[#4A3C24]"
                                    }`}
                                    style={{ width: `${qtd > 0 ? Math.max(pctLargura, 6) : 0}%` }}
                                  />
                                </div>
                                <span
                                  className={`w-6 text-right font-bold font-sans ${
                                    ehSeguranca ? "text-[#C13D33]" : "text-black"
                                  }`}
                                >
                                  {qtd}
                                </span>
                              </div>
                            );
                          })}
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-2.5 border-t border-black/10 text-xs font-sans">
                      <span className="text-black/55">Balanço de Polaridade:</span>
                      <div>
                        <span className="text-emerald-700 font-bold font-sans">
                          {pctPositivos}% Positivos/Neutros
                        </span>
                        <span className="mx-1 text-black/30">•</span>
                        <span className="text-[#C13D33] font-bold font-sans">{pctAtencao}% Atenção</span>
                      </div>
                    </div>
                  </div>
                </section>

                {/* Resumo por Restaurante e por Prato */}
                <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                  <div className="bg-white rounded-2xl border border-black/10 p-5 shadow-xs flex flex-col gap-3">
                    <h2 className="text-base font-bold text-black font-sans">
                      Indicadores por Restaurante
                    </h2>
                    <div className="overflow-x-auto font-sans">
                      <table className="w-full text-xs border-collapse">
                        <thead>
                          <tr className="border-b border-black/10 text-left text-[11px] uppercase tracking-wider text-black/60">
                            <th className="py-2 pr-2">Restaurante</th>
                            <th className="py-2 px-2">Avaliações</th>
                            <th className="py-2 px-2">Nota média</th>
                            <th className="py-2 px-2">Problemas</th>
                            <th className="py-2 px-2">Alta prior.</th>
                            <th className="py-2 pl-2">Principal Foco</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-black/5 font-sans">
                          {indicadores.por_restaurante.map((r) => (
                            <tr key={r.nome} className="hover:bg-black/2">
                              <td className="py-2.5 pr-2 font-bold text-black">
                                {r.nome.replace(" (fictício)", "")}
                              </td>
                              <td className="py-2.5 px-2">{r.total}</td>
                              <td className="py-2.5 px-2 font-semibold">{r.nota_media ?? "—"}</td>
                              <td className="py-2.5 px-2">{r.problemas}</td>
                              <td className="py-2.5 px-2 font-bold text-[#C13D33]">{r.alta}</td>
                              <td className="py-2.5 pl-2 text-black/70">
                                {r.categoria_mais_recorrente
                                  ? ROTULOS_CURTOS_CATEGORIA[r.categoria_mais_recorrente] ||
                                    ROTULOS_CATEGORIA[r.categoria_mais_recorrente]
                                  : "Sem problemas"}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  <div className="bg-white rounded-2xl border border-black/10 p-5 shadow-xs flex flex-col gap-3">
                    <h2 className="text-base font-bold text-black font-sans">
                      Indicadores por Prato (quando informado)
                    </h2>
                    {indicadores.por_prato.length === 0 ? (
                      <p className="text-xs text-black/50 font-sans">
                        Nenhuma avaliação com prato associado.
                      </p>
                    ) : (
                      <div className="overflow-x-auto max-h-60 font-sans custom-scrollbar">
                        <table className="w-full text-xs border-collapse">
                          <thead>
                            <tr className="border-b border-black/10 text-left text-[11px] uppercase tracking-wider text-black/60">
                              <th className="py-2 pr-2">Prato</th>
                              <th className="py-2 px-2">Avaliações</th>
                              <th className="py-2 px-2">Nota média</th>
                              <th className="py-2 px-2">Problemas</th>
                              <th className="py-2 px-2">Alta prior.</th>
                              <th className="py-2 pl-2">Foco</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-black/5 font-sans">
                            {indicadores.por_prato.map((p) => (
                              <tr key={p.nome} className="hover:bg-black/2">
                                <td className="py-2.5 pr-2 font-bold text-black">{p.nome}</td>
                                <td className="py-2.5 px-2">{p.total}</td>
                                <td className="py-2.5 px-2 font-semibold">{p.nota_media ?? "—"}</td>
                                <td className="py-2.5 px-2">{p.problemas}</td>
                                <td className="py-2.5 px-2 font-bold text-[#C13D33]">{p.alta}</td>
                                <td className="py-2.5 pl-2 text-black/70">
                                  {p.categoria_mais_recorrente
                                    ? ROTULOS_CURTOS_CATEGORIA[p.categoria_mais_recorrente] ||
                                      ROTULOS_CATEGORIA[p.categoria_mais_recorrente]
                                    : "Elogios"}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </section>

                {/* Seção Integrada: Evidências Literais & Auditoria de Decisões */}
                {renderBlocoAuditoriaDecisoes(8)}
              </div>
            )}

            {/* ABA 2: TABELA COMPLETA */}
            {abaAtiva === "tabela" && renderBlocoAuditoriaDecisoes(null)}

            {/* ABA 3: MÉTRICAS IA */}
            {abaAtiva === "metricas" && (
              <section className="flex flex-col gap-5 font-sans">
                {/* Bloco 1: Qualidade vs Rótulos de Referência */}
                <div className="bg-white rounded-2xl border border-black/10 p-5 shadow-xs flex flex-col gap-4">
                  <div>
                    <h2 className="text-base font-bold text-black font-sans">
                      Qualidade das Classificações vs. Rótulos de Referência Independentes
                    </h2>
                    <p className="text-xs text-black/60 mt-0.5">
                      Calculado sobre o dataset fictício rotulado ({avaliacaoRef?.total_com_referencia || 0} itens). Os rótulos ficam isolados no servidor e não são enviados ao modelo.
                    </p>
                  </div>

                  {!avaliacaoRef ? (
                    <p className="text-xs text-black/50">
                      Esta execução não possui rótulos de referência associados. Execute sobre o dataset fictício para calcular acurácia, precisão e recall.
                    </p>
                  ) : (
                    <>
                      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                        <div className="p-3.5 rounded-xl bg-[#F8EDDB]/30 border border-black/10">
                          <span className="text-[11px] text-black/60 font-semibold">
                            Acurácia Categoria (IA)
                          </span>
                          <p className="text-2xl font-extrabold text-black font-sans mt-1">
                            {formatarPct(avaliacaoRef.ia.acuracia_categoria.valor)}
                          </p>
                          <span className="text-[11px] text-black/55 font-sans">
                            {avaliacaoRef.ia.acuracia_categoria.corretos}/{avaliacaoRef.ia.acuracia_categoria.total} • Flexível:{" "}
                            {formatarPct(avaliacaoRef.ia.acuracia_categoria_flexivel.valor)}
                          </span>
                        </div>

                        <div className="p-3.5 rounded-xl bg-[#F8EDDB]/30 border border-black/10">
                          <span className="text-[11px] text-black/60 font-semibold">
                            Acurácia Prioridade (IA)
                          </span>
                          <p className="text-2xl font-extrabold text-black font-sans mt-1">
                            {formatarPct(avaliacaoRef.ia.acuracia_prioridade.valor)}
                          </p>
                          <span className="text-[11px] text-black/55 font-sans">
                            {avaliacaoRef.ia.acuracia_prioridade.corretos}/{avaliacaoRef.ia.acuracia_prioridade.total} corretas
                          </span>
                        </div>

                        <div className="p-3.5 rounded-xl bg-[#F8EDDB]/30 border border-black/10">
                          <span className="text-[11px] text-black/60 font-semibold">
                            Alta Prioridade — Precisão
                          </span>
                          <p className="text-2xl font-extrabold text-[#C13D33] font-sans mt-1">
                            {formatarPct(avaliacaoRef.ia.prioridade_alta.precisao)}
                          </p>
                          <span className="text-[11px] text-black/55 font-sans">
                            VP={avaliacaoRef.ia.prioridade_alta.vp} • FP={avaliacaoRef.ia.prioridade_alta.fp}
                          </span>
                        </div>

                        <div className="p-3.5 rounded-xl bg-[#F8EDDB]/30 border border-black/10">
                          <span className="text-[11px] text-black/60 font-semibold">
                            Alta Prioridade — Recall
                          </span>
                          <p className="text-2xl font-extrabold text-[#C13D33] font-sans mt-1">
                            {formatarPct(avaliacaoRef.ia.prioridade_alta.recall)}
                          </p>
                          <span className="text-[11px] text-black/55 font-sans">
                            VP={avaliacaoRef.ia.prioridade_alta.vp} • FN={avaliacaoRef.ia.prioridade_alta.fn}
                          </span>
                        </div>

                        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200">
                          <span className="text-[11px] text-emerald-900 font-semibold">
                            Acurácia Pós-Revisão Humana
                          </span>
                          <p className="text-2xl font-extrabold text-emerald-800 font-sans mt-1">
                            Cat: {formatarPct(avaliacaoRef.pos_revisao.acuracia_categoria.valor)}
                          </p>
                          <span className="text-[11px] text-emerald-900/80 font-sans">
                            Pri: {formatarPct(avaliacaoRef.pos_revisao.acuracia_prioridade.valor)} ({avaliacaoRef.pos_revisao.itens_revisados} revisados)
                          </span>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                        <div className="p-3.5 rounded-xl bg-black/2 border border-black/10">
                          <h3 className="text-[11px] font-bold uppercase tracking-wider text-black/60 mb-2">
                            Principais Confusões de Categoria (Referência → Previsto)
                          </h3>
                          <ul className="text-xs space-y-1.5 font-sans">
                            {avaliacaoRef.ia.principais_erros_categoria.map((e) => (
                              <li key={e.par} className="flex justify-between border-b border-black/5 pb-1">
                                <span className="text-black/80">{e.par}</span>
                                <strong className="text-[#C13D33] font-sans">{e.quantidade}</strong>
                              </li>
                            ))}
                          </ul>
                        </div>
                        <div className="p-3.5 rounded-xl bg-black/2 border border-black/10">
                          <h3 className="text-[11px] font-bold uppercase tracking-wider text-black/60 mb-2">
                            Principais Confusões de Prioridade (Referência → Previsto)
                          </h3>
                          <ul className="text-xs space-y-1.5 font-sans">
                            {avaliacaoRef.ia.principais_erros_prioridade.map((e) => (
                              <li key={e.par} className="flex justify-between border-b border-black/5 pb-1">
                                <span className="text-black/80">{e.par}</span>
                                <strong className="text-[#C13D33] font-sans">{e.quantidade}</strong>
                              </li>
                            ))}
                          </ul>
                        </div>
                      </div>
                    </>
                  )}
                </div>

                {/* Bloco 2: Tempo manual vs IA */}
                <div className="bg-white rounded-2xl border border-black/10 p-5 shadow-xs flex flex-col gap-4">
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div>
                      <h2 className="text-base font-bold text-black font-sans">
                        Comparação de Tempo: Processo Manual vs. Assistido por IA (mesma amostra)
                      </h2>
                      <p className="text-xs text-black/60 mt-0.5">
                        Fórmula: Redução (%) = (tempo manual − tempo IA com revisão) / tempo manual × 100.
                      </p>
                    </div>

                    {!sessaoManualAtiva && (
                      <div className="flex items-center gap-2">
                        <label className="text-xs font-semibold text-black/70">Amostra manual:</label>
                        <select
                          value={tamanhoAmostraManual}
                          onChange={(e) => setTamanhoAmostraManual(Number(e.target.value))}
                          className="h-9 rounded-lg border border-black/15 bg-white px-2.5 text-xs"
                        >
                          <option value={5}>5 avaliações</option>
                          <option value={10}>10 avaliações</option>
                          <option value={20}>20 avaliações</option>
                          <option value={54}>Todas as 54 avaliações</option>
                        </select>
                        <button
                          type="button"
                          onClick={iniciarSessaoManual}
                          className="h-9 px-3.5 rounded-lg bg-[#4A3C24] hover:bg-black text-white text-xs font-semibold cursor-pointer transition-colors"
                        >
                          Cronometrar classificação manual
                        </button>
                      </div>
                    )}
                  </div>

                  {sessaoManualAtiva && demoItens[indiceManual] && (
                    <div className="p-4 rounded-xl bg-[#F8EDDB]/60 border border-[#C13D33]/30 flex flex-col gap-3">
                      <div className="flex justify-between items-center text-xs font-bold text-[#C13D33]">
                        <span>
                          Classificação manual cronometrada — Item {indiceManual + 1} de {tamanhoAmostraManual} (
                          {demoItens[indiceManual].origem_id})
                        </span>
                        <button
                          type="button"
                          onClick={() => setSessaoManualAtiva(false)}
                          className="text-black/60 hover:text-black cursor-pointer"
                        >
                          Cancelar
                        </button>
                      </div>
                      <p className="text-sm font-medium bg-white p-3 rounded-lg border border-black/10">
                        &ldquo;{demoItens[indiceManual].texto}&rdquo;
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                        <div>
                          <label className="text-xs font-semibold block mb-1">Categoria principal</label>
                          <select
                            value={manualCatAtual}
                            onChange={(e) => setManualCatAtual(e.target.value)}
                            className="w-full h-9 rounded-lg border border-black/15 bg-white px-2.5 text-xs"
                          >
                            {Object.entries(ROTULOS_CATEGORIA).map(([k, v]) => (
                              <option key={k} value={k}>
                                {v}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="text-xs font-semibold block mb-1">Prioridade</label>
                          <select
                            value={manualPriAtual}
                            onChange={(e) => setManualPriAtual(e.target.value)}
                            className="w-full h-9 rounded-lg border border-black/15 bg-white px-2.5 text-xs"
                          >
                            <option value="baixa">Baixa</option>
                            <option value="media">Média</option>
                            <option value="alta">Alta</option>
                          </select>
                        </div>
                        <button
                          type="button"
                          disabled={salvandoSessaoManual}
                          onClick={registrarPassoManual}
                          className="h-9 px-4 rounded-lg bg-[#C13D33] text-white text-xs font-semibold cursor-pointer"
                        >
                          {indiceManual + 1 < tamanhoAmostraManual
                            ? "Confirmar e próximo →"
                            : "Finalizar e calcular métricas"}
                        </button>
                      </div>
                    </div>
                  )}

                  {comparacaoTempo?.mesma_amostra ? (
                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                      <div className="p-3.5 rounded-xl bg-[#F8EDDB]/30 border border-black/10">
                        <span className="text-xs text-black/60 font-semibold">
                          Tempo Manual ({comparacaoTempo.mesma_amostra.itens} itens)
                        </span>
                        <p className="text-2xl font-extrabold text-black font-sans mt-1">
                          {formatarTempo(comparacaoTempo.mesma_amostra.tempo_manual_ms)}
                        </p>
                      </div>
                      <div className="p-3.5 rounded-xl bg-[#F8EDDB]/30 border border-black/10">
                        <span className="text-xs text-black/60 font-semibold">
                          Processamento IA (rateado)
                        </span>
                        <p className="text-2xl font-extrabold text-black font-sans mt-1">
                          {formatarTempo(comparacaoTempo.mesma_amostra.tempo_processamento_rateado_ms)}
                        </p>
                      </div>
                      <div className="p-3.5 rounded-xl bg-[#F8EDDB]/30 border border-black/10">
                        <span className="text-xs text-black/60 font-semibold">
                          Tempo em Revisão Humana
                        </span>
                        <p className="text-2xl font-extrabold text-black font-sans mt-1">
                          {formatarTempo(comparacaoTempo.mesma_amostra.tempo_revisao_ms)}
                        </p>
                      </div>
                      <div className="p-3.5 rounded-xl border border-[#C13D33]/30 bg-red-50">
                        <span className="text-xs text-[#C13D33] font-semibold">
                          Redução de Tempo (c/ revisão)
                        </span>
                        <p className="text-2xl font-extrabold text-[#C13D33] font-sans mt-1">
                          {comparacaoTempo.mesma_amostra.reducao_percentual !== null
                            ? `${comparacaoTempo.mesma_amostra.reducao_percentual}%`
                            : "—"}
                        </p>
                        {comparacaoTempo.mesma_amostra.aviso && (
                          <span className="text-[11px] text-amber-900 block mt-0.5">
                            ⚠️ {comparacaoTempo.mesma_amostra.aviso}
                          </span>
                        )}
                      </div>
                    </div>
                  ) : (
                    <p className="text-xs text-black/55">
                      Nenhuma sessão de classificação manual foi medida ainda para este usuário. Use o botão{" "}
                      <strong>Cronometrar classificação manual</strong> acima para medir o tempo humano real na mesma amostra.
                    </p>
                  )}

                  {sessoesManuais.length > 0 && (
                    <div className="text-xs text-black/65 pt-2 border-t border-black/10 font-sans">
                      <strong>Sessões manuais registradas:</strong>{" "}
                      {sessoesManuais.map((s) => (
                        <span key={s.id} className="inline-block mr-3">
                          Sessão #{s.id}: {s.total_itens} itens em {formatarTempo(s.tempo_total_ms)} (média{" "}
                          {formatarTempo(s.tempo_medio_ms)}/item, acurácia cat.{" "}
                          {formatarPct(s.acuracia_categoria?.valor)})
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </section>
            )}
          </>
        )}
      </main>

      {/* MODAL DE REVISÃO HUMANA */}
      {analiseSelecionada && (
        <div
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[1px] flex items-center justify-center p-4 font-sans"
          onClick={() => setAnaliseSelecionada(null)}
        >
          <div
            className="bg-white rounded-2xl max-w-xl w-full p-6 shadow-2xl border border-black/10 flex flex-col gap-4 max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-xl font-bold text-[#C13D33] font-serif italic">
                  Revisão de Decisão — {analiseSelecionada.origem_id}
                </h3>
                <p className="text-xs text-black/60 mt-0.5">
                  A previsão original da IA permanece preservada separadamente para cálculo de acurácia inicial.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAnaliseSelecionada(null)}
                className="text-sm font-bold text-black/50 hover:text-black cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="p-3.5 rounded-xl bg-[#F8EDDB]/40 border-l-3 border-[#C13D33] text-xs space-y-1">
              <div className="font-bold text-black">
                {(analiseSelecionada.restaurante || "Restaurante não informado").replace(" (fictício)", "")}{" "}
                {analiseSelecionada.prato ? `• ${analiseSelecionada.prato}` : ""}{" "}
                {analiseSelecionada.nota !== null ? `• Nota ${analiseSelecionada.nota}` : ""}
              </div>
              <p className="text-sm text-black italic mt-1">&ldquo;{analiseSelecionada.texto}&rdquo;</p>
            </div>

            <div className="p-3.5 rounded-xl bg-black/3 border border-black/10 text-xs space-y-1.5 text-black/80 font-sans">
              <div className="font-bold text-black">Previsão original da IA (imutável):</div>
              <div>
                Categoria: <strong>{ROTULOS_CATEGORIA[analiseSelecionada.ia_categoria] || "—"}</strong> • Prioridade:{" "}
                <strong className="uppercase">{analiseSelecionada.ia_prioridade || "—"}</strong> • Confiança:{" "}
                <strong className="font-sans">
                  {analiseSelecionada.ia_confianca !== null
                    ? `${Math.round(analiseSelecionada.ia_confianca * 100)}%`
                    : "—"}
                </strong>
              </div>
              <div>
                Evidência literal extraída: <em>&ldquo;{analiseSelecionada.ia_evidencia || "—"}&rdquo;</em>{" "}
                {analiseSelecionada.ia_evidencia_valida === false && (
                  <span className="text-[#C13D33] font-bold">(Ausente literalmente no texto)</span>
                )}
              </div>
              <div>Justificativa da IA: {analiseSelecionada.ia_justificativa || "—"}</div>
              {analiseSelecionada.motivos_revisao?.length > 0 && (
                <div>
                  Motivos de triagem:{" "}
                  {analiseSelecionada.motivos_revisao.map((m) => ROTULOS_MOTIVO[m] || m).join(", ")}
                </div>
              )}
            </div>

            <form onSubmit={handleSalvarRevisao} className="flex flex-col gap-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-black block mb-1">
                    Categoria revisada
                  </label>
                  <select
                    value={revCategoria}
                    onChange={(e) => setRevCategoria(e.target.value)}
                    className="w-full h-10 rounded-lg border border-black/15 bg-white px-3 text-xs"
                  >
                    {Object.entries(ROTULOS_CATEGORIA).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-xs font-semibold text-black block mb-1">
                    Prioridade revisada
                  </label>
                  <select
                    value={revPrioridade}
                    onChange={(e) => setRevPrioridade(e.target.value)}
                    className="w-full h-10 rounded-lg border border-black/15 bg-white px-3 text-xs"
                  >
                    <option value="baixa">Baixa</option>
                    <option value="media">Média</option>
                    <option value="alta">Alta</option>
                  </select>
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs font-semibold text-black cursor-pointer">
                <input
                  type="checkbox"
                  checked={revSuspeita}
                  onChange={(e) => setRevSuspeita(e.target.checked)}
                />
                Manter sinalização de protocolo sanitário (suspeita de segurança alimentar)
              </label>

              <div>
                <label className="text-xs font-semibold text-black block mb-1">
                  Observação da auditoria humana (opcional)
                </label>
                <textarea
                  rows={2}
                  value={revComentario}
                  onChange={(e) => setRevComentario(e.target.value)}
                  placeholder="Ex.: Ironia sobre tempo de espera; corrigido de outros para espera."
                  className="w-full rounded-lg border border-black/15 bg-white p-2.5 text-xs"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAnaliseSelecionada(null)}
                  className="px-4 py-2 rounded-lg border border-black/15 text-xs font-semibold text-black/70 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={salvandoRevisao}
                  className="px-4 py-2 rounded-lg bg-[#C13D33] hover:bg-[#a6332a] text-white text-xs font-semibold cursor-pointer"
                >
                  {salvandoRevisao ? "Salvando..." : "Salvar Revisão Humana"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default RadarFeedbacks;

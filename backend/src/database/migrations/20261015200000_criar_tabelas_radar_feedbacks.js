/**
 * Radar de Feedbacks: tabelas NOVAS para persistir execuções da IA,
 * previsões originais, revisões humanas e sessões de classificação manual.
 * Não altera nenhuma tabela existente. Reversível via `down`.
 *
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
export async function up(knex) {
    await knex.schema.createTable('radar_execucoes', (table) => {
        table.increments('id').primary();
        table.integer('usuario_id').unsigned().notNullable()
            .references('id').inTable('usuarios').onDelete('CASCADE');
        table.string('fonte', 20).notNullable(); // demo | avaliacoes | manual
        table.string('modo', 20).notNullable(); // openai | simulado
        table.string('modelo', 100).notNullable();
        table.string('versao_prompt', 20).notNullable();
        table.string('dataset_versao', 20).nullable();
        table.integer('total_itens').unsigned().notNullable().defaultTo(0);
        table.integer('total_falhas').unsigned().notNullable().defaultTo(0);
        table.integer('tempo_processamento_ms').unsigned().nullable();
        table.string('status', 30).notNullable();
        table.timestamps(true, true);
    });

    await knex.schema.createTable('radar_analises', (table) => {
        table.increments('id').primary();
        table.integer('execucao_id').unsigned().notNullable()
            .references('id').inTable('radar_execucoes').onDelete('CASCADE');
        table.string('origem_id', 50).notNullable();
        table.integer('id_avaliacao').unsigned().nullable()
            .references('id').inTable('avaliacoes').onDelete('SET NULL');
        table.integer('id_restaurante').unsigned().nullable()
            .references('id').inTable('restaurantes').onDelete('SET NULL');
        table.string('restaurante', 150).nullable();
        table.string('prato', 150).nullable();
        table.decimal('nota', 2, 1).nullable();
        table.text('texto').notNullable();

        // Previsão ORIGINAL da IA — nunca é sobrescrita pela revisão.
        table.string('ia_categoria', 40).nullable();
        table.text('ia_categorias_secundarias').nullable(); // JSON
        table.string('ia_prioridade', 10).nullable();
        table.string('ia_sentimento', 10).nullable();
        table.boolean('ia_suspeita_seguranca').notNullable().defaultTo(false);
        table.boolean('ia_ambigua').notNullable().defaultTo(false);
        table.decimal('ia_confianca', 3, 2).nullable();
        table.text('ia_resumo').nullable();
        table.text('ia_evidencia').nullable();
        table.boolean('ia_evidencia_valida').nullable();
        table.text('ia_acao_recomendada').nullable();
        table.text('ia_justificativa').nullable();
        table.text('ia_resposta_bruta').nullable();
        table.string('ia_erro_codigo', 40).nullable();
        table.text('ia_erro_mensagem').nullable();
        table.integer('ia_tentativas').unsigned().nullable();
        table.integer('ia_duracao_ms').unsigned().nullable();
        table.boolean('requer_revisao').notNullable().defaultTo(false);
        table.text('motivos_revisao').nullable(); // JSON

        // Correção humana, registrada separadamente.
        table.string('revisao_categoria', 40).nullable();
        table.string('revisao_prioridade', 10).nullable();
        table.boolean('revisao_suspeita_seguranca').nullable();
        table.string('revisao_comentario', 500).nullable();
        table.integer('revisao_tempo_ms').unsigned().nullable();
        table.integer('revisado_por').unsigned().nullable()
            .references('id').inTable('usuarios').onDelete('SET NULL');
        table.timestamp('revisado_em').nullable();

        table.timestamps(true, true);
        table.index(['execucao_id']);
    });

    await knex.schema.createTable('radar_sessoes_manuais', (table) => {
        table.increments('id').primary();
        table.integer('usuario_id').unsigned().notNullable()
            .references('id').inTable('usuarios').onDelete('CASCADE');
        table.string('dataset_versao', 20).nullable();
        table.integer('total_itens').unsigned().notNullable();
        table.integer('tempo_total_ms').unsigned().notNullable();
        table.timestamps(true, true);
    });

    await knex.schema.createTable('radar_classificacoes_manuais', (table) => {
        table.increments('id').primary();
        table.integer('sessao_id').unsigned().notNullable()
            .references('id').inTable('radar_sessoes_manuais').onDelete('CASCADE');
        table.string('origem_id', 50).notNullable();
        table.string('categoria', 40).notNullable();
        table.string('prioridade', 10).notNullable();
        table.integer('tempo_ms').unsigned().notNullable();
        table.index(['sessao_id']);
    });
}

/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
export async function down(knex) {
    await knex.schema.dropTableIfExists('radar_classificacoes_manuais');
    await knex.schema.dropTableIfExists('radar_sessoes_manuais');
    await knex.schema.dropTableIfExists('radar_analises');
    await knex.schema.dropTableIfExists('radar_execucoes');
}

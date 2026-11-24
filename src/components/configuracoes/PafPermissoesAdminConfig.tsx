import React, { useState, useEffect } from 'react';
import { Scale, ShieldCheck, Sliders, Users, CheckCircle2, Lock, Unlock, Search } from 'lucide-react';
import { Funcionario } from '../../types';
import { storageService } from '../../services/storageService';
import { toastService } from '../../services/toastService';

export const PafPermissoesAdminConfig: React.FC = () => {
  const [funcionarios, setFuncionarios] = useState<Funcionario[]>(storageService.getFuncionarios());
  const [search, setSearch] = useState('');

  useEffect(() => {
    return storageService.subscribe(() => {
      setFuncionarios(storageService.getFuncionarios());
    });
  }, []);

  const filtered = funcionarios.filter(f => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      (f.nome || '').toLowerCase().includes(q) ||
      (f.cargoNome || '').toLowerCase().includes(q) ||
      (f.setorNome || '').toLowerCase().includes(q) ||
      (f.cpf || '').includes(q)
    );
  });

  const togglePermission = (func: Funcionario, permId: 'paf' | 'paf_parametros') => {
    const current = (func.permissoesModulos || []).map(m => String(m).toLowerCase().trim());
    const hasPerm = current.includes(permId);

    let next: string[];
    if (hasPerm) {
      next = current.filter(m => m !== permId);
      // Se revogar o módulo PAF principal, revoga também parâmetros
      if (permId === 'paf') {
        next = next.filter(m => m !== 'paf_parametros');
      }
    } else {
      next = [...current, permId];
      // Se conceder parâmetros & multas, garante acesso à seção PAF
      if (permId === 'paf_parametros' && !next.includes('paf')) {
        next.push('paf');
      }
    }

    storageService.saveFuncionario({
      ...func,
      permissoesModulos: Array.from(new Set(next))
    });

    toastService.success(
      'Permissão Atualizada',
      `Permissão ${permId === 'paf' ? 'Seção PAF' : 'Botão Parâmetros & Multas'} ${!hasPerm ? 'concedida' : 'revogada'} para ${func.nome}.`
    );
  };

  return (
    <div className="space-y-5 animate-in fade-in duration-200">
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="p-3 bg-indigo-100 text-indigo-700 rounded-2xl shrink-0">
            <Scale className="w-7 h-7" />
          </div>
          <div>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
              Painel do Administrador • Controle de Acesso PAF
            </span>
            <h2 className="text-lg font-black text-slate-900 mt-1">
              Permissões da Seção PAF & Parâmetros e Multas
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Defina quais colaboradores podem acessar a seção <strong>PAF — Processo Administrativo Fiscal</strong> e quem pode abrir o botão <strong>Parâmetros & Multas / Motor de Regras Visual</strong>. Administradores Gerais e Desenvolvedor Master possuem acesso completo automático.
            </p>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
            <Users className="w-4 h-4 text-indigo-600" />
            <span>Matriz de Permissões por Funcionário ({filtered.length})</span>
          </div>
          <div className="relative w-full sm:w-72">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Filtrar colaborador, setor ou cargo..."
              className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-indigo-500 outline-none"
            />
          </div>
        </div>

        <div className="overflow-x-auto border border-slate-200 rounded-xl">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase text-[11px]">
              <tr>
                <th className="px-4 py-2.5">Colaborador</th>
                <th className="px-4 py-2.5">Cargo / Setor</th>
                <th className="px-4 py-2.5 text-center">Acesso à Seção PAF</th>
                <th className="px-4 py-2.5 text-center">Botão Parâmetros & Multas (Motor de Regras)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map(func => {
                const perms = (func.permissoesModulos || []).map(p => String(p).toLowerCase().trim());
                const isAdminOrDev =
                  func.cpf.replace(/\D/g, '') === '93413530259' ||
                  func.cargoId === 'crg-dev' ||
                  (func.cargoNome || '').toLowerCase().includes('administrador') ||
                  func.matricula === '0' ||
                  func.matricula === '1';
                const hasPaf = perms.includes('paf');
                const hasParam = perms.includes('paf_parametros');

                return (
                  <tr key={func.id} className="hover:bg-slate-50/80">
                    <td className="px-4 py-2.5">
                      <div className="font-bold text-slate-900">{func.nome}</div>
                      <div className="text-[11px] text-slate-500 font-mono">
                        Mat. {func.matricula} • {func.ativo ? 'Ativo' : 'Inativo'}
                      </div>
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="font-semibold text-slate-700">{func.cargoNome}</div>
                      <div className="text-[11px] text-slate-500">{func.setorNome}</div>
                    </td>
                    <td className="px-4 py-2.5 text-center">
                      {isAdminOrDev ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-purple-50 text-purple-800 border border-purple-200 text-[11px] font-bold">
                          <ShieldCheck className="w-3.5 h-3.5" />
                          Admin / Master
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => togglePermission(func, 'paf')}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                            hasPaf
                              ? 'bg-emerald-600 text-white border-emerald-700 hover:bg-emerald-700'
                              : 'bg-slate-100 text-slate-600 border-slate-300 hover:bg-slate-200'
                          }`}
                        >
                          {hasPaf ? <Unlock className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
                          {hasPaf ? 'Liberado' : 'Bloqueado'}
                        </button>
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-center">
                      {isAdminOrDev ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-purple-50 text-purple-800 border border-purple-200 text-[11px] font-bold">
                          <Sliders className="w-3.5 h-3.5" />
                          Admin / Master
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => togglePermission(func, 'paf_parametros')}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                            hasParam
                              ? 'bg-indigo-600 text-white border-indigo-700 hover:bg-indigo-700'
                              : 'bg-slate-100 text-slate-600 border-slate-300 hover:bg-slate-200'
                          }`}
                        >
                          {hasParam ? <CheckCircle2 className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
                          {hasParam ? 'Liberado' : 'Bloqueado'}
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

import { useCallback, useState } from 'react';
import { ScrollView, Text, View, TouchableOpacity, ActivityIndicator } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { Image } from 'expo-image';
import { ExpandablePhoto } from '@/components/ui/image-viewer/ExpandablePhoto';
import { useTeamStore } from '@/stores/teamStore';
import { AppIcon } from '@/components/ui/AppIcon';
import CustomAlert from '@/components/ui/CustomAlert';
import { SecondaryHeader } from '@/components/ui/SecondaryHeader';
import { useCustomAlert } from '@/hooks/useCustomAlert';
import { fetchChallengesInbox, acceptChallengeWithNotification, fetchSquadReadiness, updateChallengeStatus, cancelChallenge, getChallengeErrorMessage, isChallengeRuleRejection } from '@/lib/challenge-actions';
import type { ChallengeInboxEntry } from '@/components/ranking/types';
import { missingPlayersNote } from '@/lib/squad-rules';
import { Logger } from '@/lib/logger';
import { TABLE_WIDTH } from '@/constants/layout';
import { ScrollTabs } from '@/components/tournaments/ScrollTabs';

const STATUS_CONFIG: Record<string, { label: string; bg: string; text: string }> = {
    ACEPTADA: { label: '✓ Aceptado', bg: 'bg-brand-primary/15', text: 'text-brand-primary' },
    RECHAZADA: { label: '✕ Rechazado', bg: 'bg-danger-error/15', text: 'text-danger-error' },
    CANCELADA: { label: '↩ Cancelado', bg: 'bg-surface-high', text: 'text-neutral-on-surface-variant' },
};

export default function ChallengesInboxScreen() {
    const { activeTeamId, myTeams } = useTeamStore();
    const { showAlert, AlertComponent } = useCustomAlert();

    // R3: `accept_challenge` y las policies de UPDATE sobre `challenges` exigen
    // CAPITAN/SUBCAPITAN, pero esta pantalla mostraba Aceptar/Rechazar/Cancelar
    // a todo el plantel. Mismo patrón que Ranking, Partidos y el detalle.
    const activeRole = myTeams.find((t) => t.id === activeTeamId)?.role;
    const canManageChallenges = activeRole === 'CAPITAN' || activeRole === 'SUBCAPITAN';

    const [loading, setLoading] = useState(true);
    const [challenges, setChallenges] = useState<ChallengeInboxEntry[]>([]);
    const [tab, setTab] = useState<'RECIBIDOS' | 'ENVIADOS' | 'HISTORIAL'>('RECIBIDOS');
    const [actionLoading, setActionLoading] = useState<string | null>(null);

    // P3-62: aceptó, pero su plantel no alcanza para confirmar el partido.
    const [missingNote, setMissingNote] = useState<string | null>(null);

    const loadInbox = useCallback(async () => {
        if (!activeTeamId) return;
        try {
            setLoading(true);
            const data = await fetchChallengesInbox(activeTeamId);
            setChallenges(data);
        } catch (error: any) {
            Logger.error('No se pudo cargar la bandeja de desafíos', {
                scope: 'challenge-inbox.loadInbox',
                activeTeamId,
                error,
            });
            showAlert('Error', error.message || 'No se pudieron cargar los desafíos.');
        } finally {
            setLoading(false);
        }
    }, [activeTeamId, showAlert]);

    useFocusEffect(useCallback(() => { loadInbox(); }, [loadInbox]));

    // Misma ficha que se abre desde Ranking y Buscar.
    function openOpponentTeam(teamId: string) {
        router.push({ pathname: '/team-stats', params: { teamId, viewerTeamId: activeTeamId ?? '' } });
    }

    async function handleAccept(c: ChallengeInboxEntry) {
        try {
            setActionLoading(c.challengeId);
            const { matchId } = await acceptChallengeWithNotification(c.challengeId, c.opponentTeamId, c.matchType);
            Logger.info('Desafío aceptado', {
                scope: 'challenge-inbox.handleAccept',
                challengeId: c.challengeId,
                opponentTeamId: c.opponentTeamId,
                activeTeamId,
                matchId,
            });
            const [squad] = await Promise.all([
                activeTeamId && c.matchType === 'RANKING' ? fetchSquadReadiness(activeTeamId).catch(() => null) : null,
                loadInbox(),
            ]);
            const missing = squad ? missingPlayersNote(squad) : null;
            if (missing) {
                setMissingNote(missing);
                return;
            }
            showAlert(
                '¡Partido creado!',
                'El desafío fue aceptado. Ahora propongan día y cancha.',
                () => router.push({ pathname: '/match-detail' as never, params: { matchId } }),
            );
        } catch (error: unknown) {
            const detail = {
                scope: 'challenge-inbox.handleAccept',
                challengeId: c.challengeId,
                opponentTeamId: c.opponentTeamId,
                activeTeamId,
                error,
            };

            // Mismo criterio que ChallengeButton: una regla de negocio se
            // registra como `info`, no como incidente. Acá el caso típico es un
            // desafío que quedó viejo — el rival ya no está disponible, o el par
            // estrenó otro partido de ranking mientras tanto.
            if (isChallengeRuleRejection(error)) {
                Logger.info('Aceptación rechazada por una regla de negocio', detail);
            } else {
                Logger.error('No se pudo aceptar el desafío', detail);
            }

            // `accept_challenge` también rechaza con RANKING_MATCH_ACTIVE: entre
            // que se mandó el desafío y que el rival lo acepta pueden pasar
            // días, y en el medio el par puede haber estrenado otro partido.
            showAlert('Error', getChallengeErrorMessage(error, 'No se pudo aceptar el desafío.'));
        } finally {
            setActionLoading(null);
        }
    }

    async function handleReject(challengeId: string) {
        try {
            setActionLoading(challengeId);
            await updateChallengeStatus(challengeId, 'RECHAZADA');
            Logger.info('Desafío rechazado', {
                scope: 'challenge-inbox.handleReject',
                challengeId,
                activeTeamId,
            });
            showAlert('Listo', 'Desafío rechazado.');
            await loadInbox();
        } catch (error: any) {
            Logger.error('No se pudo rechazar el desafío', {
                scope: 'challenge-inbox.handleReject',
                challengeId,
                activeTeamId,
                error,
            });
            showAlert('Error', error.message || 'No se pudo rechazar el desafío.');
        } finally {
            setActionLoading(null);
        }
    }

    async function handleCancel(challengeId: string) {
        try {
            setActionLoading(challengeId);
            await cancelChallenge(challengeId);
            Logger.info('Desafío cancelado', {
                scope: 'challenge-inbox.handleCancel',
                challengeId,
                activeTeamId,
            });
            showAlert('Cancelado', 'El desafío fue cancelado.');
            await loadInbox();
        } catch (error: any) {
            Logger.error('No se pudo cancelar el desafío', {
                scope: 'challenge-inbox.handleCancel',
                challengeId,
                activeTeamId,
                error,
            });
            showAlert('Error', error.message || 'No se pudo cancelar el desafío.');
        } finally {
            setActionLoading(null);
        }
    }

    const filteredChallenges = challenges.filter(c => {
        if (tab === 'RECIBIDOS') return c.direction === 'RECIBIDO' && c.status === 'ENVIADA';
        if (tab === 'ENVIADOS') return c.direction === 'ENVIADO' && c.status === 'ENVIADA';
        return c.status !== 'ENVIADA';
    });

    const unreadCount = challenges.filter(c => c.direction === 'RECIBIDO' && c.status === 'ENVIADA').length;

    return (
        <View className="flex-1 bg-surface-base">
            {/* Se va el GlobalHeader: mostraba el icono de desafios con su badge
                estando ya adentro de la bandeja de desafios. */}
            <SecondaryHeader title="Desafíos" />
            <ScrollView className="px-4" contentContainerStyle={{ ...TABLE_WIDTH, paddingTop: 8, paddingBottom: 60 }}>

                {/* Tabs */}
                <ScrollTabs
                    tabs={[
                        { key: 'RECIBIDOS', label: 'Recibidos', badge: unreadCount },
                        { key: 'ENVIADOS', label: 'Enviados' },
                        { key: 'HISTORIAL', label: 'Historial' },
                    ]}
                    active={tab}
                    onChange={(key) => setTab(key as typeof tab)}
                />

                {loading ? (
                    <ActivityIndicator color="#50D675" className="mt-10" />
                ) : filteredChallenges.length === 0 ? (
                    <View className="flex-1 items-center justify-center px-4 py-14">
                        <AppIcon family="material-community" name="sword-cross" size={64} color="#869585" />
                        <Text className="font-displayBlack mt-5 text-center text-lg uppercase text-neutral-on-surface">
                            {tab === 'RECIBIDOS'
                                ? 'Nadie te desafió todavía'
                                : tab === 'ENVIADOS'
                                    ? 'No enviaste desafíos'
                                    : 'Sin desafíos cerrados'}
                        </Text>
                        <Text className="font-ui mt-2 text-center text-sm leading-5 text-neutral-on-surface-variant">
                            {tab === 'RECIBIDOS'
                                ? 'Cuando otro equipo te desafíe, el partido aparece acá para que lo aceptes o lo rechaces.'
                                : tab === 'ENVIADOS'
                                    ? 'Buscá un rival en el Ranking y mandale un desafío: te va a quedar listado acá hasta que responda.'
                                    : 'Acá van a quedar los desafíos que ya se aceptaron, se rechazaron o vencieron.'}
                        </Text>
                    </View>
                ) : (
                    filteredChallenges.map(c => (
                        <View key={c.challengeId} className="border-b border-surface-variant py-4">
                            <View className="mb-3 flex-row items-center gap-3">
                                {c.opponentShieldUrl ? (
                                    <ExpandablePhoto
                                        uri={c.opponentShieldUrl}
                                        subject={{ kind: 'shield', teamId: c.opponentTeamId }}
                                        title={c.opponentTeamName}
                                    >
                                        <Image source={{ uri: c.opponentShieldUrl }} style={{ width: 42, height: 42, borderRadius: 21 }} contentFit="cover" />
                                    </ExpandablePhoto>
                                ) : (
                                    <View className="h-[42px] w-[42px] items-center justify-center rounded-full bg-surface-high">
                                        <AppIcon family="material-community" name="shield" size={20} color="#869585" />
                                    </View>
                                )}
                                <TouchableOpacity
                                    className="flex-1"
                                    onPress={() => openOpponentTeam(c.opponentTeamId)}
                                    accessibilityRole="button"
                                    accessibilityLabel={`Ver el equipo ${c.opponentTeamName}`}
                                >
                                    <Text className="font-uiBold text-[15px] text-neutral-on-surface">{c.opponentTeamName}</Text>
                                    <Text className="font-ui mt-0.5 text-xs text-neutral-on-surface-variant">
                                        {new Date(c.createdAt).toLocaleDateString('es-AR')} · {c.direction === 'RECIBIDO' ? 'Enviado por' : 'Por'} {c.creatorName.split(' ')[0]}
                                    </Text>
                                </TouchableOpacity>
                                <View className={`rounded px-2 py-0.5 ${c.matchType === 'RANKING' ? 'bg-warning-tertiary/15' : 'bg-info-secondary/10'}`}>
                                    <Text className={`font-uiBold text-[11px] ${c.matchType === 'RANKING' ? 'text-warning-tertiary' : 'text-info-secondary'}`}>
                                        {c.matchType === 'RANKING' ? 'Ranking' : 'Amistoso'}
                                    </Text>
                                </View>
                            </View>

                            <View className="mb-3 flex-row items-center justify-between">
                                <Text className="font-ui text-[13px] text-neutral-on-surface-variant">Rating rival: <Text className="font-uiBold text-neutral-on-surface">{c.opponentElo}</Text></Text>
                                {/* Antes había que salir a buscar al rival para saber quién te desafiaba (pedido de Agustín, 27/11). */}
                                <TouchableOpacity onPress={() => openOpponentTeam(c.opponentTeamId)} className="flex-row items-center gap-1 py-1 pl-3" hitSlop={8}>
                                    <Text className="font-uiBold text-[13px] text-brand-primary">Ver equipo</Text>
                                    <AppIcon family="material-community" name="chevron-right" size={16} color="#50D675" />
                                </TouchableOpacity>
                            </View>

                            {/* Recibido pendiente: Aceptar / Rechazar (sólo capitanía) */}
                            {c.status === 'ENVIADA' && c.direction === 'RECIBIDO' && (
                                canManageChallenges ? (
                                    <View className="flex-row gap-2.5">
                                        {actionLoading === c.challengeId ? (
                                            <View className="flex-1 items-center py-2.5">
                                                <ActivityIndicator color="#50D675" size="small" />
                                            </View>
                                        ) : (
                                            <>
                                                <TouchableOpacity onPress={() => handleAccept(c)} className="min-h-[44px] flex-1 items-center justify-center rounded-lg bg-brand-primary">
                                                    <Text className="font-uiBold text-sm text-surface-base">Aceptar</Text>
                                                </TouchableOpacity>
                                                <TouchableOpacity onPress={() => handleReject(c.challengeId)} className="min-h-[44px] flex-1 items-center justify-center rounded-lg border border-danger-error/40">
                                                    <Text className="font-uiBold text-sm text-danger-error">Rechazar</Text>
                                                </TouchableOpacity>
                                            </>
                                        )}
                                    </View>
                                ) : (
                                    // Se muestra el desafío igual: enterarse de que los desafiaron
                                    // es información útil para todo el plantel.
                                    <View className="rounded-lg bg-surface-low px-4 py-2.5">
                                        <Text className="font-ui text-center text-xs text-neutral-on-surface-variant">
                                            Solo el capitán o subcapitán puede responder este desafío.
                                        </Text>
                                    </View>
                                )
                            )}

                            {/* Enviado pendiente: Esperando + Cancelar (sólo capitanía) */}
                            {c.status === 'ENVIADA' && c.direction === 'ENVIADO' && (
                                <View className="flex-row items-center justify-between">
                                    <Text className="font-uiBold text-[13px] text-warning-tertiary">Esperando respuesta</Text>
                                    {!canManageChallenges ? null : actionLoading === c.challengeId ? (
                                        <ActivityIndicator color="#869585" size="small" />
                                    ) : (
                                        <TouchableOpacity onPress={() => handleCancel(c.challengeId)} className="min-h-[40px] justify-center rounded-lg border border-surface-variant bg-surface-low px-4">
                                            <Text className="font-uiBold text-[13px] text-neutral-on-surface">Cancelar</Text>
                                        </TouchableOpacity>
                                    )}
                                </View>
                            )}

                            {/* Historial: badge de estado */}
                            {c.status !== 'ENVIADA' && (() => {
                                const cfg = STATUS_CONFIG[c.status];
                                return cfg ? (
                                    <View className={`self-start rounded px-2 py-0.5 ${cfg.bg}`}>
                                        <Text className={`font-uiBold text-[11px] ${cfg.text}`}>{cfg.label}</Text>
                                    </View>
                                ) : null;
                            })()}
                        </View>
                    ))
                )}
            </ScrollView>
            {AlertComponent}
            <CustomAlert
                visible={missingNote !== null}
                title="¡Partido creado!"
                message={`${missingNote ?? ''} Mientras tanto, ya pueden proponer día y cancha.`}
                onClose={() => setMissingNote(null)}
                action={{
                    label: 'Invitar jugadores',
                    onPress: () => router.push({ pathname: '/team-manage', params: { teamId: activeTeamId ?? '' } }),
                }}
            />
        </View>
    );
}

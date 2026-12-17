import { apiClient } from '../client';
import type {
  NoticeActivityApi,
  CommGroupApi,
  CommMemberApi,
  CommunicationApi,
  DeleteCommGroupResponse,
  PollVoteResultApi,
  PublishCommunicationPayload,
} from '../types';

/** GET /api/communications/notices */
export async function getCommunicationsNotices(signal?: AbortSignal): Promise<CommunicationApi[]> {
  return apiClient<CommunicationApi[]>('/api/communications/notices', { signal });
}

/** GET /api/communications/groups */
export async function getCommGroups(signal?: AbortSignal): Promise<CommGroupApi[]> {
  return apiClient<CommGroupApi[]>('/api/communications/groups', { signal });
}

/** GET /api/communications/members */
export async function getCommMembers(signal?: AbortSignal): Promise<CommMemberApi[]> {
  return apiClient<CommMemberApi[]>('/api/communications/members', { signal });
}

/** POST /api/communications/publish */
export async function publishCommunication(body: PublishCommunicationPayload): Promise<CommunicationApi> {
  return apiClient<CommunicationApi>('/api/communications/publish', { method: 'POST', body });
}

/** POST /api/communications/{id}/replies */
export async function replyToCommunication(
  messageId: number,
  body: string,
): Promise<CommunicationApi> {
  return apiClient<CommunicationApi>(`/api/communications/${messageId}/replies`, {
    method: 'POST',
    body: { body },
  });
}

/** POST /api/communications/{id}/read */
export async function markCommunicationRead(messageId: number): Promise<CommunicationApi> {
  return apiClient<CommunicationApi>(`/api/communications/${messageId}/read`, { method: 'POST' });
}

/** GET /api/communications/{id}/activity — who it went to and who has seen / replied / voted */
export async function getNoticeActivity(messageId: number, signal?: AbortSignal): Promise<NoticeActivityApi> {
  return apiClient<NoticeActivityApi>(`/api/communications/${messageId}/activity`, { signal });
}

/** POST /api/communications/{id}/poll-vote */
export async function voteOnPoll(messageId: number, optionId: number): Promise<PollVoteResultApi> {
  return apiClient<PollVoteResultApi>(`/api/communications/${messageId}/poll-vote`, {
    method: 'POST',
    body: { option_id: optionId },
  });
}

/** POST /api/communications/groups */
export async function createCommGroup(
  name: string,
  memberIds: number[],
): Promise<CommGroupApi> {
  return apiClient<CommGroupApi>('/api/communications/groups', {
    method: 'POST',
    body: { name, member_ids: memberIds },
  });
}

/** DELETE /api/communications/groups/{id} */
export async function deleteCommGroup(groupId: number): Promise<DeleteCommGroupResponse> {
  return apiClient<DeleteCommGroupResponse>(`/api/communications/groups/${groupId}`, { method: 'DELETE' });
}

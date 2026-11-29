import { useCallback, useEffect, useRef } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  addInterest,
  cancelSlot,
  createActivity,
  createSlot,
  getInterestedUsers,
  getMyCalendar,
  getSlots,
  getVisibleSlots,
  removeInterest,
  setActivityStatus,
  updateAccess,
  updateActivity,
  updateSlot,
} from './api'
import type { ActivityAction, ActivityInput, SlotInput } from './types'

export const dashboardKeys = {
  myCalendar: ['my-calendar'] as const,
  slots: ['slots'] as const,
  visibleSlots: ['visible-slots'] as const,
  interested: (activityId: string) => ['interested', activityId] as const,
}

export function useMyCalendar() {
  return useQuery({ queryKey: dashboardKeys.myCalendar, queryFn: getMyCalendar })
}

export function useSlots(scope: 'own' | 'visible' = 'own') {
  return useQuery({
    queryKey: scope === 'visible' ? dashboardKeys.visibleSlots : dashboardKeys.slots,
    queryFn: scope === 'visible' ? getVisibleSlots : getSlots,
  })
}

export function useInterestedUsers(activityId: string, enabled: boolean) {
  return useQuery({
    queryKey: dashboardKeys.interested(activityId),
    queryFn: () => getInterestedUsers(activityId),
    enabled,
    staleTime: Infinity,
  })
}

type Notify = (text: string) => void

type StatusInput = { id: string; action: ActivityAction }
type AccessInput = { id: string; blocked: boolean; firstName: string }

export function useDashboardActions(notify: Notify) {
  const queryClient = useQueryClient()
  const notifyRef = useRef(notify)

  useEffect(() => {
    notifyRef.current = notify
  }, [notify])

  const refresh = useCallback(async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: dashboardKeys.slots }),
      queryClient.invalidateQueries({ queryKey: dashboardKeys.visibleSlots }),
      queryClient.invalidateQueries({ queryKey: dashboardKeys.myCalendar }),
    ])
  }, [queryClient])

  const failure = useCallback(() => {
    notifyRef.current('That change could not be saved. Please try again.')
  }, [])

  const created = useMutation({
    mutationFn: createSlot,
    onSuccess: async () => {
      await refresh()
      notifyRef.current('Slot created.')
    },
    onError: failure,
  })
  const edited = useMutation({
    mutationFn: ({ id, input }: { id: string; input: SlotInput }) => updateSlot(id, input),
    onSuccess: async () => {
      await refresh()
      notifyRef.current('Slot updated.')
    },
    onError: failure,
  })
  const cancelled = useMutation({
    mutationFn: cancelSlot,
    onSuccess: async () => {
      await refresh()
      notifyRef.current('Slot cancelled.')
    },
    onError: failure,
  })
  const activityAdded = useMutation({
    mutationFn: createActivity,
    onSuccess: async () => {
      await refresh()
      notifyRef.current('Activity added.')
    },
    onError: failure,
  })
  const activityEdited = useMutation({
    mutationFn: ({ id, input }: { id: string; input: Partial<ActivityInput> }) =>
      updateActivity(id, input),
    onSuccess: async () => {
      await refresh()
      notifyRef.current('Activity updated.')
    },
    onError: failure,
  })
  const activityStatus = useMutation({
    mutationFn: ({ id, action }: StatusInput) => setActivityStatus(id, action),
    onSuccess: async (_result, input) => {
      await refresh()
      const messages: Record<ActivityAction, string> = {
        confirm: 'Activity confirmed.',
        close: 'Activity closed.',
        reopen: 'Activity reopened.',
        cancel: 'Activity cancelled.',
      }
      notifyRef.current(messages[input.action])
    },
    onError: failure,
  })
  const interestAdded = useMutation({
    mutationFn: addInterest,
    onSuccess: async () => {
      await refresh()
      notifyRef.current('You’re in! Good things are better together.')
    },
    onError: failure,
  })
  const interestRemoved = useMutation({
    mutationFn: removeInterest,
    onSuccess: async () => {
      await refresh()
      notifyRef.current('Your interest has been removed.')
    },
    onError: failure,
  })
  const access = useMutation({
    mutationFn: ({ id, blocked }: AccessInput) => updateAccess(id, blocked),
    onSuccess: async (_result, input) => {
      await refresh()
      notifyRef.current(
        input.blocked ? `Blocked ${input.firstName}.` : `Unblocked ${input.firstName}.`,
      )
    },
    onError: failure,
  })

  const run = async (task: Promise<unknown>) => {
    try {
      await task
      return true
    } catch {
      return false
    }
  }

  return {
    createSlot: (input: SlotInput) => run(created.mutateAsync(input)),
    editSlot: (id: string, input: SlotInput) => run(edited.mutateAsync({ id, input })),
    cancelSlot: (id: string) => run(cancelled.mutateAsync(id)),
    addActivity: (input: ActivityInput) => run(activityAdded.mutateAsync(input)),
    editActivity: (id: string, input: Partial<ActivityInput>) =>
      run(activityEdited.mutateAsync({ id, input })),
    setActivityStatus: (input: StatusInput) => run(activityStatus.mutateAsync(input)),
    toggleInterest: ({ id, joined }: { id: string; joined: boolean }) =>
      run(joined ? interestRemoved.mutateAsync(id) : interestAdded.mutateAsync(id)),
    updateAccess: (input: AccessInput) => run(access.mutateAsync(input)),
  }
}

export type DashboardActions = ReturnType<typeof useDashboardActions>
